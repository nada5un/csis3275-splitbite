package com.splitbite.controller;

import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import com.splitbite.entity.Bill;
import com.splitbite.service.BillService;

@RestController
@RequestMapping("/api/bills")
public class BillController {

    private final BillService billService;

    public BillController(BillService billService) {
        this.billService = billService;
    }

    @PostMapping
    public ResponseEntity<Bill> createBill(
            @RequestBody Map<String, String> request) {

        String name = request.get("name");

        if (name == null || name.isBlank()) {
            return ResponseEntity.badRequest().build();
        }

        Bill bill = billService.createBill(name);

        return ResponseEntity.ok(bill);
    }
    
    @GetMapping("/{shareCode}")
    public ResponseEntity<Bill> getBill(
            @PathVariable String shareCode) {

        try {
            Bill bill = billService.getBillByShareCode(shareCode);
            return ResponseEntity.ok(bill);
        } catch (java.util.NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }
}