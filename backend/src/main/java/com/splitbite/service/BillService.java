package com.splitbite.service;

import java.util.UUID;

import org.springframework.stereotype.Service;

import com.splitbite.entity.Bill;
import com.splitbite.repository.BillRepository;

@Service
public class BillService {

    private final BillRepository billRepository;

    public BillService(BillRepository billRepository) {
        this.billRepository = billRepository;
    }

    public Bill createBill(String name) {

        String shareCode;

        do {
            shareCode = UUID.randomUUID()
                    .toString()
                    .substring(0, 6)
                    .toUpperCase();
        } while (billRepository.findByShareCode(shareCode).isPresent());

        Bill bill = new Bill(name, shareCode);

        return billRepository.save(bill);
    }
    
    public Bill getBillByShareCode(String shareCode) {
        return billRepository.findByShareCode(shareCode)
                .orElseThrow(() ->
                    new java.util.NoSuchElementException("Bill not found")
                );
    }
}