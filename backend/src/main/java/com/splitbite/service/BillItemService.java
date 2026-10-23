package com.splitbite.service;

import java.math.BigDecimal;
import java.util.List;

import org.springframework.stereotype.Service;

import com.splitbite.entity.Bill;
import com.splitbite.entity.BillItem;
import com.splitbite.repository.BillItemRepository;
import java.util.NoSuchElementException;

@Service
public class BillItemService {

    private final BillService billService;
    private final BillItemRepository billItemRepository;

    public BillItemService(
            BillService billService,
            BillItemRepository billItemRepository) {
        this.billService = billService;
        this.billItemRepository = billItemRepository;
    }

    public BillItem addItem(
            String shareCode,
            String name,
            BigDecimal price,
            int quantity) {

        Bill bill = billService.getBillByShareCode(shareCode);

        BillItem item = new BillItem(name, price, quantity, bill);

        return billItemRepository.save(item);
    }
    
    public BillItem updateItem(
            String shareCode,
            Long itemId,
            String name,
            BigDecimal price,
            int quantity) {

        Bill bill = billService.getBillByShareCode(shareCode);

        BillItem item = billItemRepository.findById(itemId)
                .orElseThrow(() ->
                    new NoSuchElementException("Item not found"));

        // Make sure the item belongs to this bill
        if (!item.getBillId().equals(bill.getId())) {
            throw new NoSuchElementException("Item not found in this bill");
        }

        item.setName(name);
        item.setPrice(price);
        item.setQuantity(quantity);

        return billItemRepository.save(item);
    }

    public void deleteItem(String shareCode, Long itemId) {

        Bill bill = billService.getBillByShareCode(shareCode);

        BillItem item = billItemRepository.findById(itemId)
                .orElseThrow(() ->
                    new NoSuchElementException("Item not found"));

        if (!item.getBillId().equals(bill.getId())) {
            throw new NoSuchElementException("Item not found in this bill");
        }

        billItemRepository.delete(item);
    }

    public List<BillItem> getItems(String shareCode) {
        Bill bill = billService.getBillByShareCode(shareCode);
        return billItemRepository.findByBill_Id(bill.getId());
    }
}