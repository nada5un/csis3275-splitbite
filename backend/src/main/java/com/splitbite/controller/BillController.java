package com.splitbite.controller;

import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import com.splitbite.entity.Bill;
import com.splitbite.service.BillService;
import com.splitbite.service.BillAccessService;
import com.splitbite.service.AccessTokens;
import com.splitbite.service.ParticipantService;
import java.math.BigDecimal;

@RestController
@RequestMapping("/api/bills")
public class BillController {

    private final BillService billService;
    private final BillAccessService access;
    private final ParticipantService participants;

    public BillController(BillService billService, BillAccessService access, ParticipantService participants) {
        this.billService = billService;
        this.access = access;
        this.participants = participants;
    }

    @PostMapping
    public ResponseEntity<?> createBill(
            @RequestBody Map<String, String> request) {

        String name = request.get("name");

        if (name == null || name.isBlank() || name.trim().length() > 100) {
            return ResponseEntity.badRequest().build();
        }

        String token = AccessTokens.issue();
        Bill bill = billService.createBill(name.trim(), AccessTokens.hash(token));

        return ResponseEntity.ok(Map.of("id", bill.getId(), "name", bill.getName(),
                "shareCode", bill.getShareCode(), "tax", bill.getTax(), "tip", bill.getTip(), "hostToken", token));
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
    
    @GetMapping("/{shareCode}/access")
    public ResponseEntity<?> getAccess(@PathVariable String shareCode,
            @RequestHeader(value = "X-Host-Token", required = false) String token) {
        try {
            boolean host = access.isHost(shareCode, token);
            var person = host ? access.hostParticipant(shareCode, token) : null;
            if (person == null) return ResponseEntity.ok(Map.of("host", host));
            return ResponseEntity.ok(Map.of("host", true, "participant", Map.of(
                    "id", person.getId(), "name", person.getName(), "billId", person.getBillId())));
        } catch (java.util.NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @PostMapping("/{shareCode}/host-participant")
    public ResponseEntity<?> linkHost(@PathVariable String shareCode,
            @RequestHeader(value = "X-Host-Token", required = false) String host,
            @RequestHeader(value = "X-Participant-Token", required = false) String guest,
            @RequestBody Map<String, Long> request) {
        try {
            access.requireHost(shareCode, host);
            Long id = request.get("participantId");
            if (id == null) return ResponseEntity.badRequest().build();
            access.requireParticipant(shareCode, id, guest);
            var person = participants.linkHost(shareCode, id);
            return ResponseEntity.ok(Map.of("id", person.getId(), "name", person.getName(), "billId", person.getBillId()));
        } catch (java.util.NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @PutMapping("/{shareCode}/charges")
    public ResponseEntity<?> updateCharges(
            @PathVariable String shareCode,
            @RequestHeader(value = "X-Host-Token", required = false) String token,
            @RequestBody Map<String, Object> request) {

        try {
            access.requireHost(shareCode, token);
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
                    shareCode, tax, tip, tipPercent,
                    request.get("taxMode") == null ? null : request.get("taxMode").toString(),
                    readRates(request.get("itemTaxRates")));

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

    private Map<Long, BigDecimal> readRates(Object raw) {
        if (raw == null) return null;
        if (!(raw instanceof Map<?, ?> values)) throw new IllegalArgumentException("Invalid item tax rates");
        Map<Long, BigDecimal> rates = new java.util.HashMap<>();
        for (var entry : values.entrySet()) {
            if (entry.getValue() == null) throw new IllegalArgumentException("Missing item tax rate");
            var id = Long.valueOf(entry.getKey().toString());
            if (rates.put(id, new BigDecimal(entry.getValue().toString())) != null)
                throw new IllegalArgumentException("Duplicate item");
        }
        return rates;
    }
}
