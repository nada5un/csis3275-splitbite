package com.splitbite.service;

import java.util.List;
import java.util.NoSuchElementException;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.splitbite.entity.*;
import com.splitbite.repository.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class ItemClaimService {

    private final BillService billService;
    private final BillItemRepository itemRepository;
    private final ParticipantRepository participantRepository;
    private final ItemClaimRepository claimRepository;

    public ItemClaimService(
            BillService billService,
            BillItemRepository itemRepository,
            ParticipantRepository participantRepository,
            ItemClaimRepository claimRepository) {

        this.billService = billService;
        this.itemRepository = itemRepository;
        this.participantRepository = participantRepository;
        this.claimRepository = claimRepository;
    }

    private BillItem getValidItem(String code, Long itemId) {
        return getValidItem(code, itemId, false);
    }

    private BillItem getValidItem(String code, Long itemId, boolean lock) {
        Bill bill = billService.getBillByShareCode(code);

        BillItem item = (lock ? itemRepository.findForUpdate(itemId) : itemRepository.findById(itemId))
                .orElseThrow(() ->
                    new NoSuchElementException("Item not found"));

        if (!item.getBillId().equals(bill.getId())) {
            throw new NoSuchElementException("Item not found");
        }

        return item;
    }

    @Transactional
    public ItemClaim claimItem(
            String code, Long itemId, Long participantId) {

        Participant participant = participantRepository
                .findForUpdate(participantId)
                .orElseThrow(() ->
                    new NoSuchElementException("Participant not found"));

        BillItem item = getValidItem(code, itemId, true);

        if (!participant.getBillId().equals(item.getBillId())) {
            throw new IllegalArgumentException(
                    "Participant belongs to another bill");
        }

        if (claimRepository
                .findByItem_IdAndParticipant_Id(itemId, participantId)
                .isPresent()) {
            throw new IllegalArgumentException(
                    "Item already claimed by participant");
        }

        return claimRepository.save(
                new ItemClaim(item, participant));
    }

    public List<ItemClaim> getClaims(String code, Long itemId) {
        getValidItem(code, itemId);
        return claimRepository.findByItem_Id(itemId);
    }

    @Transactional
    public void unclaimItem(
            String code, Long itemId, Long participantId) {

        participantRepository.findForUpdate(participantId)
                .orElseThrow(() -> new NoSuchElementException("Participant not found"));
        getValidItem(code, itemId, true);

        ItemClaim claim = claimRepository
                .findByItem_IdAndParticipant_Id(itemId, participantId)
                .orElseThrow(() ->
                    new NoSuchElementException("Claim not found"));

        claimRepository.delete(claim);
    }
    
    public List<Map<String, Object>> getSharedAmounts(
            String code, Long itemId) {

        BillItem item = getValidItem(code, itemId);

        List<ItemClaim> claims = claimRepository
                .findByItem_Id(itemId)
                .stream()
                .sorted(Comparator.comparing(ItemClaim::getId))
                .toList();

        if (claims.isEmpty()) {
            return List.of();
        }

        // Total = price * quantity
        BigDecimal total = item.getPrice()
                .multiply(BigDecimal.valueOf(item.getQuantity()))
                .setScale(2, RoundingMode.HALF_UP);

        // Work in cents to avoid rounding problems
        long totalCents = total.movePointRight(2)
                .longValueExact();

        int count = claims.size();

        long baseCents = totalCents / count;
        long remainder = totalCents % count;

        List<Map<String, Object>> result = new ArrayList<>();

        for (int i = 0; i < count; i++) {

            ItemClaim claim = claims.get(i);

            long cents = baseCents + (i < remainder ? 1 : 0);

            BigDecimal amount = BigDecimal
                    .valueOf(cents, 2);

            result.add(Map.of(
                    "participantId", claim.getParticipantId(),
                    "participantName", claim.getParticipantName(),
                    "itemId", itemId,
                    "amount", amount
            ));
        }

        return result;
    }
}
