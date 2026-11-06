package com.splitbite.service;

import java.math.BigDecimal;
import java.util.List;

import org.springframework.stereotype.Service;

import com.splitbite.entity.Bill;
import com.splitbite.entity.BillItem;
import com.splitbite.repository.BillItemRepository;
import java.util.NoSuchElementException;
import org.springframework.transaction.annotation.Transactional;
import com.splitbite.repository.ItemClaimRepository;

@Service
public class BillItemService {

    private final BillService billService;
    private final BillItemRepository billItemRepository;
    private final ItemClaimRepository claims;

    public BillItemService(
            BillService billService,
            BillItemRepository billItemRepository, ItemClaimRepository claims) {
        this.billService = billService;
        this.billItemRepository = billItemRepository;
        this.claims = claims;
    }

    @Transactional
    public BillItem addItem(
            String shareCode,
            String name,
            BigDecimal price,
            int quantity) {
        return addItem(shareCode, name, price, quantity, null);
    }

    @Transactional
    public BillItem addItem(String shareCode, String name, BigDecimal price, int quantity, BigDecimal taxRate) {

        Bill bill = billService.getBillByShareCode(shareCode);

        BillItem item = new BillItem(name, price, quantity, bill);
        if ("ITEMIZED".equals(bill.getTaxMode())) bill.setTaxReviewRequired(true);
        item.setTaxRate(taxRate);

        return billItemRepository.save(item);
    }
    
    @Transactional
    public BillItem updateItem(
            String shareCode,
            Long itemId,
            String name,
            BigDecimal price,
            int quantity) {
        return updateItem(shareCode, itemId, name, price, quantity, false, null);
    }

    @Transactional
    public BillItem updateItem(String shareCode, Long itemId, String name, BigDecimal price,
            int quantity, boolean updateTaxRate, BigDecimal taxRate) {

        Bill bill = billService.getBillByShareCode(shareCode);

        BillItem item = billItemRepository.findForUpdate(itemId)
                .orElseThrow(() ->
                    new NoSuchElementException("Item not found"));

        // Make sure the item belongs to this bill
        if (!item.getBillId().equals(bill.getId())) {
            throw new NoSuchElementException("Item not found in this bill");
        }

        item.setName(name);
        item.setPrice(price);
        item.setQuantity(quantity);
        if ("ITEMIZED".equals(bill.getTaxMode())) bill.setTaxReviewRequired(true);
        if (updateTaxRate) item.setTaxRate(taxRate);

        return billItemRepository.save(item);
    }

    @Transactional
    public void deleteItem(String shareCode, Long itemId) {

        Bill bill = billService.getBillByShareCode(shareCode);

        BillItem item = billItemRepository.findForUpdate(itemId)
                .orElseThrow(() ->
                    new NoSuchElementException("Item not found"));

        if (!item.getBillId().equals(bill.getId())) {
            throw new NoSuchElementException("Item not found in this bill");
        }

        claims.deleteAllByItem_Id(itemId);
        if ("ITEMIZED".equals(bill.getTaxMode())) bill.setTaxReviewRequired(true);
        claims.flush();
        billItemRepository.delete(item);
    }

    public List<BillItem> getItems(String shareCode) {
        Bill bill = billService.getBillByShareCode(shareCode);
        return billItemRepository.findByBill_Id(bill.getId());
    }
}
