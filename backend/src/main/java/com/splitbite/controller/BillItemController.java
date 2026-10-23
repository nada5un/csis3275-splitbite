package com.splitbite.controller;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import com.splitbite.entity.BillItem;
import com.splitbite.service.BillItemService;

@RestController
@RequestMapping("/api/bills/{shareCode}/items")
public class BillItemController {

    private final BillItemService billItemService;

    public BillItemController(BillItemService billItemService) {
        this.billItemService = billItemService;
    }

    @PostMapping
    public ResponseEntity<?> addItem(
            @PathVariable String shareCode,
            @RequestBody Map<String, Object> request) {

        try {
            String name = (String) request.get("name");
            BigDecimal price = new BigDecimal(request.get("price").toString());
            int quantity = Integer.parseInt(request.get("quantity").toString());

            if (name == null || name.isBlank()
                    || price.compareTo(BigDecimal.ZERO) < 0
                    || quantity <= 0) {
                return ResponseEntity.badRequest().build();
            }

            BillItem item = billItemService.addItem(
                    shareCode, name, price, quantity);

            return ResponseEntity.ok(Map.of(
                    "id", item.getId(),
                    "name", item.getName(),
                    "price", item.getPrice(),
                    "quantity", item.getQuantity(),
                    "billId", item.getBillId()
            ));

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

            return ResponseEntity.ok(items.stream().map(item -> Map.of(
                    "id", item.getId(),
                    "name", item.getName(),
                    "price", item.getPrice(),
                    "quantity", item.getQuantity(),
                    "billId", item.getBillId()
            )).toList());

        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }
    
    @PutMapping("/{itemId}")
    public ResponseEntity<?> updateItem(
            @PathVariable String shareCode,
            @PathVariable Long itemId,
            @RequestBody Map<String, Object> request) {

        try {
            String name = (String) request.get("name");
            BigDecimal price = new BigDecimal(request.get("price").toString());
            int quantity = Integer.parseInt(request.get("quantity").toString());

            if (name == null || name.isBlank()
                    || price.compareTo(BigDecimal.ZERO) < 0
                    || quantity <= 0) {
                return ResponseEntity.badRequest().build();
            }

            BillItem item = billItemService.updateItem(
                    shareCode, itemId, name, price, quantity);

            return ResponseEntity.ok(Map.of(
                    "id", item.getId(),
                    "name", item.getName(),
                    "price", item.getPrice(),
                    "quantity", item.getQuantity(),
                    "billId", item.getBillId()
            ));

        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        } catch (IllegalArgumentException | NullPointerException e) {
            return ResponseEntity.badRequest().build();
        }
    }

    @DeleteMapping("/{itemId}")
    public ResponseEntity<Void> deleteItem(
            @PathVariable String shareCode,
            @PathVariable Long itemId) {

        try {
            billItemService.deleteItem(shareCode, itemId);
            return ResponseEntity.noContent().build();

        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }
}