package com.splitbite.service;

import java.util.UUID;

import org.springframework.stereotype.Service;

import com.splitbite.entity.Bill;
import com.splitbite.repository.BillRepository;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

import com.splitbite.entity.BillItem;
import com.splitbite.repository.BillItemRepository;

@Service
public class BillService {

	private final BillRepository billRepository;
	private final BillItemRepository billItemRepository;

	public BillService(
	        BillRepository billRepository,
	        BillItemRepository billItemRepository) {

	    this.billRepository = billRepository;
	    this.billItemRepository = billItemRepository;
	}
    public Bill createBill(String name, String hostTokenHash) {

        String shareCode;

        do {
            shareCode = UUID.randomUUID()
                    .toString()
                    .substring(0, 6)
                    .toUpperCase();
        } while (billRepository.findByShareCode(shareCode).isPresent());

        Bill bill = new Bill(name, shareCode);
        bill.setHostTokenHash(hostTokenHash);

        return billRepository.save(bill);
    }
    
    public Bill getBillByShareCode(String shareCode) {
        return billRepository.findByShareCode(shareCode)
                .orElseThrow(() ->
                    new java.util.NoSuchElementException("Bill not found")
                );
    }
    
    @org.springframework.transaction.annotation.Transactional
    public Bill updateTaxAndTip(
            String shareCode,
            BigDecimal tax,
            BigDecimal tip,
            BigDecimal tipPercent) {
        return updateTaxAndTip(shareCode, tax, tip, tipPercent, null, null);
    }

    @org.springframework.transaction.annotation.Transactional
    public Bill updateTaxAndTip(String shareCode, BigDecimal tax, BigDecimal tip,
            BigDecimal tipPercent, String taxMode, java.util.Map<Long, BigDecimal> rates) {

        Bill bill = billRepository.findForUpdateByShareCode(shareCode).orElseThrow();
        if (taxMode != null && !java.util.Set.of("PROPORTIONAL", "ITEMIZED").contains(taxMode))
            throw new IllegalArgumentException("Invalid tax mode");
        if (rates != null) {
            var items = billItemRepository.findByBill_Id(bill.getId());
            if (rates.size() != items.size() || items.stream().anyMatch(i -> !rates.containsKey(i.getId())))
                throw new IllegalArgumentException("Review all current items before saving tax rates");
            for (var item : items) {
                BigDecimal rate = rates.get(item.getId());
                if (rate == null || rate.signum() < 0 || rate.scale() > 2 || rate.compareTo(new BigDecimal("100")) > 0)
                    throw new IllegalArgumentException("Invalid tax rate");
                item.setTaxRate(rate);
            }
        }

        // Validate tax amount
        if (tax == null || tax.signum() < 0
                || tax.scale() > 2) {
            throw new IllegalArgumentException("Invalid tax amount");
        }

        if ((tip == null) == (tipPercent == null)) {
            throw new IllegalArgumentException(
                    "Provide either tip or tipPercent");
        }

        BigDecimal finalTip;

        if (tipPercent != null) {

            if (tipPercent.signum() < 0) {
                throw new IllegalArgumentException(
                        "Invalid tip percentage");
            }

            // Calculate subtotal from all receipt items
            List<BillItem> items =
                    billItemRepository.findByBill_Id(bill.getId());

            BigDecimal subtotal = BigDecimal.ZERO;

            for (BillItem item : items) {
                BigDecimal itemTotal = item.getPrice()
                        .multiply(BigDecimal.valueOf(item.getQuantity()));

                subtotal = subtotal.add(itemTotal);
            }

            finalTip = subtotal
                    .multiply(tipPercent)
                    .divide(BigDecimal.valueOf(100), 2,
                            RoundingMode.HALF_UP);

        } else {

            if (tip.signum() < 0 || tip.scale() > 2) {
                throw new IllegalArgumentException(
                        "Invalid tip amount");
            }

            finalTip = tip;
        }

        bill.setTax(tax);
        bill.setTip(finalTip);
        if (taxMode != null) {
            bill.setTaxMode(taxMode);
            bill.setTaxReviewRequired(false);
        }

        return billRepository.save(bill);
    }
}
