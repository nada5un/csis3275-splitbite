package com.splitbite.controller;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import com.splitbite.entity.BillItem;
import com.splitbite.service.BillItemService;
import com.splitbite.service.BillAccessService;

@RestController
@RequestMapping("/api/bills/{shareCode}/items")
public class BillItemController {

    private final BillItemService billItemService;
    private final BillAccessService access;

    private Map<String, Object> response(BillItem item) {
        var result = new java.util.LinkedHashMap<String, Object>();
        result.put("id", item.getId()); result.put("name", item.getName());
        result.put("price", item.getPrice()); result.put("quantity", item.getQuantity());
        result.put("billId", item.getBillId()); result.put("taxRate", item.getTaxRate());
        return result;
    }

    private BigDecimal taxRate(Map<String, Object> request) {
        if (request.get("taxRate") == null) return null;
        BigDecimal rate = new BigDecimal(request.get("taxRate").toString());
        if (rate.signum() < 0 || rate.compareTo(new BigDecimal("100")) > 0 || rate.scale() > 2)
            throw new IllegalArgumentException("Invalid item tax rate");
        return rate;
    }

    public BillItemController(BillItemService billItemService, BillAccessService access) {
        this.billItemService = billItemService;
        this.access = access;
    }

    @PostMapping
    public ResponseEntity<?> addItem(
            @PathVariable String shareCode,
            @RequestHeader(value = "X-Host-Token", required = false) String token,
            @RequestBody Map<String, Object> request) {

        try {
            access.requireHost(shareCode, token);
            String name = (String) request.get("name");
            BigDecimal price = new BigDecimal(request.get("price").toString());
            int quantity = Integer.parseInt(request.get("quantity").toString());

            if (name == null || name.isBlank() || name.trim().length() > 150
                    || price.compareTo(BigDecimal.ZERO) < 0
                    || price.scale() > 2 || price.compareTo(new BigDecimal("999999.99")) > 0
                    || quantity <= 0 || quantity > 999) {
                return ResponseEntity.badRequest().build();
            }

            BillItem item = billItemService.addItem(
                    shareCode, name, price, quantity, taxRate(request));

            return ResponseEntity.ok(response(item));

        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        } catch (IllegalArgumentException | NullPointerException e) {
            return ResponseEntity.badRequest().build();
        }
    }

    @GetMapping
    public ResponseEntity<?> getItems(@PathVariable String shareCode) {
        try {
            List<BillItem> items = billItemService.getItems(shareCode);

            return ResponseEntity.ok(items.stream().map(this::response).toList());

        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }
    
    @PutMapping("/{itemId}")
    public ResponseEntity<?> updateItem(
            @PathVariable String shareCode,
            @PathVariable Long itemId,
            @RequestHeader(value = "X-Host-Token", required = false) String token,
            @RequestBody Map<String, Object> request) {

        try {
            access.requireHost(shareCode, token);
            String name = (String) request.get("name");
            BigDecimal price = new BigDecimal(request.get("price").toString());
            int quantity = Integer.parseInt(request.get("quantity").toString());

            if (name == null || name.isBlank() || name.trim().length() > 150
                    || price.compareTo(BigDecimal.ZERO) < 0
                    || price.scale() > 2 || price.compareTo(new BigDecimal("999999.99")) > 0
                    || quantity <= 0 || quantity > 999) {
                return ResponseEntity.badRequest().build();
            }

            BillItem item = billItemService.updateItem(
                    shareCode, itemId, name, price, quantity, request.containsKey("taxRate"), taxRate(request));

            return ResponseEntity.ok(response(item));

        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        } catch (IllegalArgumentException | NullPointerException e) {
            return ResponseEntity.badRequest().build();
        }
    }

    @DeleteMapping("/{itemId}")
    public ResponseEntity<Void> deleteItem(
            @PathVariable String shareCode,
            @PathVariable Long itemId,
            @RequestHeader(value = "X-Host-Token", required = false) String token) {

        try {
            access.requireHost(shareCode, token);
            billItemService.deleteItem(shareCode, itemId);
            return ResponseEntity.noContent().build();

        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }
}
