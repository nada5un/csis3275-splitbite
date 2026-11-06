package com.splitbite.service;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.NoSuchElementException;

import org.springframework.stereotype.Service;

import com.splitbite.entity.Bill;
import com.splitbite.entity.BillItem;
import com.splitbite.entity.ItemClaim;
import com.splitbite.entity.Participant;
import com.splitbite.repository.BillItemRepository;
import com.splitbite.repository.ItemClaimRepository;
import com.splitbite.repository.ParticipantRepository;

@Service
@org.springframework.transaction.annotation.Transactional(readOnly = true)
public class BillSummaryService {

    private final BillService billService;
    private final BillItemRepository itemRepository;
    private final ParticipantRepository participantRepository;
    private final ItemClaimRepository claimRepository;

    public BillSummaryService(
            BillService billService,
            BillItemRepository itemRepository,
            ParticipantRepository participantRepository,
            ItemClaimRepository claimRepository) {

        this.billService = billService;
        this.itemRepository = itemRepository;
        this.participantRepository = participantRepository;
        this.claimRepository = claimRepository;
    }

    // Response DTOs
    public record ItemDetail(
            Long itemId,
            String name,
            BigDecimal amount) {}

    public record ParticipantSummary(
            Long participantId,
            String name,
            List<ItemDetail> items,
            BigDecimal subtotal,
            BigDecimal tax,
            BigDecimal tip,
            BigDecimal total) {}

    public record BillSummary(
            Long billId,
            String shareCode,
            BigDecimal subtotal,
            BigDecimal tax,
            BigDecimal tip,
            BigDecimal grandTotal,
            boolean fullyAssigned,
            BigDecimal unclaimedSubtotal,
            BigDecimal unallocatedTax,
            BigDecimal unallocatedTip,
            BigDecimal unallocatedTotal,
            boolean taxNeedsReview,
            List<ParticipantSummary> participants) {}

    private static class PersonTotal {
        Participant participant;
        long foodCents = 0;
        long taxCents = 0;
        List<ItemDetail> items = new ArrayList<>();

        PersonTotal(Participant participant) {
            this.participant = participant;
        }
    }

    private long toCents(BigDecimal amount) {
        return amount.setScale(2, RoundingMode.UNNECESSARY)
                .movePointRight(2)
                .longValueExact();
    }

    private BigDecimal money(long cents) {
        return BigDecimal.valueOf(cents, 2);
    }

    // Allocate an amount proportionally, preserving every cent.
    private long[] allocate(long totalCents, long[] weights) {
        long[] result = new long[weights.length];

        long totalWeight = 0;
        for (long weight : weights) {
            totalWeight = Math.addExact(totalWeight, weight);
        }

        if (totalWeight == 0) {
            // The last bucket represents unallocated charges.
            result[weights.length - 1] = totalCents;
            return result;
        }

        BigInteger denominator = BigInteger.valueOf(totalWeight);
        BigInteger[] remainders = new BigInteger[weights.length];

        long allocated = 0;

        for (int i = 0; i < weights.length; i++) {
            BigInteger numerator = BigInteger.valueOf(totalCents)
                    .multiply(BigInteger.valueOf(weights[i]));

            BigInteger[] division =
                    numerator.divideAndRemainder(denominator);

            result[i] = division[0].longValueExact();
            remainders[i] = division[1];

            allocated = Math.addExact(allocated, result[i]);
        }

        long leftover = totalCents - allocated;

        List<Integer> order = new ArrayList<>();
        for (int i = 0; i < weights.length; i++) {
            order.add(i);
        }

        // Give remaining cents to the largest remainders.
        order.sort((a, b) -> {
            int comparison = remainders[b].compareTo(remainders[a]);
            return comparison != 0 ? comparison
                    : Integer.compare(a, b);
        });

        for (int i = 0; i < (int) leftover; i++) {
            result[order.get(i)]++;
        }

        return result;
    }

    public BillSummary getSummary(String shareCode) {

        Bill bill = billService.getBillByShareCode(shareCode);

        List<BillItem> items =
                itemRepository.findByBill_Id(bill.getId()).stream()
                .sorted(Comparator.comparing(BillItem::getId)).toList();
        boolean itemized = "ITEMIZED".equals(bill.getTaxMode());
        long taxCents = toCents(bill.getTax());
        long[] itemWeights = new long[items.size() + 1];
        boolean taxNeedsReview = itemized && (bill.isTaxReviewRequired() || items.stream().anyMatch(i -> i.getTaxRate() == null));
        if (itemized && !taxNeedsReview) {
            for (int i = 0; i < items.size(); i++) {
                var item = items.get(i);
                itemWeights[i] = Math.multiplyExact(toCents(item.getPrice().multiply(BigDecimal.valueOf(item.getQuantity()))),
                        item.getTaxRate().movePointRight(2).longValueExact());
            }
            taxNeedsReview = taxCents > 0 && java.util.Arrays.stream(itemWeights).allMatch(w -> w == 0);
        }
        if (taxNeedsReview) java.util.Arrays.fill(itemWeights, 0);
        long[] itemTaxes = itemized ? allocate(taxCents, itemWeights) : new long[items.size() + 1];
        long unallocatedItemTax = itemTaxes[items.size()];

        List<Participant> participants =
                participantRepository.findByBill_Id(bill.getId())
                .stream()
                .sorted(Comparator.comparing(Participant::getId))
                .toList();

        List<PersonTotal> people = new ArrayList<>();

        for (Participant participant : participants) {
            people.add(new PersonTotal(participant));
        }

        long subtotalCents = 0;
        long unclaimedCents = 0;

        for (int itemIndex = 0; itemIndex < items.size(); itemIndex++) {
            BillItem item = items.get(itemIndex);

            long itemCents = toCents(
                    item.getPrice().multiply(
                            BigDecimal.valueOf(item.getQuantity())));

            subtotalCents = Math.addExact(
                    subtotalCents, itemCents);

            List<ItemClaim> claims = claimRepository
                    .findByItem_Id(item.getId())
                    .stream()
                    .sorted(Comparator.comparing(ItemClaim::getId))
                    .toList();

            if (claims.isEmpty()) {
                unclaimedCents = Math.addExact(
                        unclaimedCents, itemCents);
                unallocatedItemTax = Math.addExact(unallocatedItemTax, itemTaxes[itemIndex]);
                continue;
            }

            long base = itemCents / claims.size();
            long remainder = itemCents % claims.size();

            for (int i = 0; i < claims.size(); i++) {
                ItemClaim claim = claims.get(i);

                long portion = base + (i < remainder ? 1 : 0);

                PersonTotal person = people.stream()
                        .filter(p -> p.participant.getId()
                                .equals(claim.getParticipantId()))
                        .findFirst()
                        .orElseThrow(() ->
                            new NoSuchElementException(
                                "Claim participant not found"));

                person.foodCents = Math.addExact(
                        person.foodCents, portion);
                person.taxCents += itemTaxes[itemIndex] / claims.size()
                        + (i < itemTaxes[itemIndex] % claims.size() ? 1 : 0);

                person.items.add(new ItemDetail(
                        item.getId(),
                        item.getName(),
                        money(portion)));
            }
        }

        // Include unclaimed food as the last allocation bucket.
        long[] weights = new long[people.size() + 1];

        for (int i = 0; i < people.size(); i++) {
            weights[i] = people.get(i).foodCents;
        }

        weights[people.size()] = unclaimedCents;

        long tipCents = toCents(bill.getTip());

        long[] taxes = itemized ? new long[weights.length] : allocate(taxCents, weights);
        if (itemized) {
            for (int i = 0; i < people.size(); i++) taxes[i] = people.get(i).taxCents;
            taxes[people.size()] = unallocatedItemTax;
        }
        long[] tips = allocate(tipCents, weights);

        List<ParticipantSummary> results = new ArrayList<>();

        for (int i = 0; i < people.size(); i++) {
            PersonTotal p = people.get(i);

            long total = Math.addExact(
                    Math.addExact(p.foodCents, taxes[i]),
                    tips[i]);

            results.add(new ParticipantSummary(
                    p.participant.getId(),
                    p.participant.getName(),
                    p.items,
                    money(p.foodCents),
                    money(taxes[i]),
                    money(tips[i]),
                    money(total)));
        }

        int unallocatedIndex = people.size();

        long unallocatedTotal = Math.addExact(
                Math.addExact(
                        unclaimedCents,
                        taxes[unallocatedIndex]),
                tips[unallocatedIndex]);

        long grandTotal = Math.addExact(
                Math.addExact(subtotalCents, taxCents),
                tipCents);

        return new BillSummary(
                bill.getId(),
                bill.getShareCode(),
                money(subtotalCents),
                money(taxCents),
                money(tipCents),
                money(grandTotal),
                unclaimedCents == 0 && !items.isEmpty() && !taxNeedsReview,
                money(unclaimedCents),
                money(taxes[unallocatedIndex]),
                money(tips[unallocatedIndex]),
                money(unallocatedTotal),
                taxNeedsReview,
                results);
    }
}
