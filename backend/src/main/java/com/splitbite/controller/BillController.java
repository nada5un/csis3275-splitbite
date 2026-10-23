package com.splitbite.controller;

import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import com.splitbite.entity.Bill;
import com.splitbite.service.BillService;
import java.math.BigDecimal;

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
    
    @PutMapping("/{shareCode}/charges")
    public ResponseEntity<?> updateCharges(
            @PathVariable String shareCode,
            @RequestBody Map<String, Object> request) {

        try {
            BigDecimal tax = new BigDecimal(
                    request.get("tax").toString());

            BigDecimal tip = request.get("tip") == null
                    ? null
                    : new BigDecimal(request.get("tip").toString());

            BigDecimal tipPercent =
                    request.get("tipPercent") == null
                    ? null
                    : new BigDecimal(
                            request.get("tipPercent").toString());

            Bill bill = billService.updateTaxAndTip(
                    shareCode, tax, tip, tipPercent);

            return ResponseEntity.ok(Map.of(
                    "id", bill.getId(),
                    "shareCode", bill.getShareCode(),
                    "tax", bill.getTax(),
                    "tip", bill.getTip()
            ));

        } catch (java.util.NoSuchElementException e) {
            return ResponseEntity.notFound().build();

        } catch (IllegalArgumentException |
                 NullPointerException e) {

            return ResponseEntity.badRequest()
                    .body(Map.of("error", "Invalid tax or tip input"));
        }
    }
}