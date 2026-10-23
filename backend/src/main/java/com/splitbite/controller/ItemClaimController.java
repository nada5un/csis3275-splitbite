package com.splitbite.controller;

import java.util.Map;
import java.util.NoSuchElementException;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import com.splitbite.entity.ItemClaim;
import com.splitbite.service.ItemClaimService;

@RestController
@RequestMapping("/api/bills/{shareCode}/items/{itemId}/claims")
public class ItemClaimController {

    private final ItemClaimService claimService;

    public ItemClaimController(ItemClaimService claimService) {
        this.claimService = claimService;
    }

    @PostMapping
    public ResponseEntity<?> claimItem(
            @PathVariable String shareCode,
            @PathVariable Long itemId,
            @RequestBody Map<String, Long> request) {

        try {
            Long participantId = request.get("participantId");

            if (participantId == null) {
                return ResponseEntity.badRequest().build();
            }

            ItemClaim claim = claimService.claimItem(
                    shareCode, itemId, participantId);

            return ResponseEntity.ok(Map.of(
                    "id", claim.getId(),
                    "itemId", claim.getItemId(),
                    "participantId", claim.getParticipantId(),
                    "participantName", claim.getParticipantName()
            ));

        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest()
                    .body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping
    public ResponseEntity<?> getClaims(
            @PathVariable String shareCode,
            @PathVariable Long itemId) {

        try {
            return ResponseEntity.ok(
                claimService.getClaims(shareCode, itemId)
                    .stream()
                    .map(c -> Map.of(
                        "id", c.getId(),
                        "itemId", c.getItemId(),
                        "participantId", c.getParticipantId(),
                        "participantName", c.getParticipantName()
                    ))
                    .toList()
            );

        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @DeleteMapping("/{participantId}")
    public ResponseEntity<Void> unclaimItem(
            @PathVariable String shareCode,
            @PathVariable Long itemId,
            @PathVariable Long participantId) {

        try {
            claimService.unclaimItem(
                    shareCode, itemId, participantId);

            return ResponseEntity.noContent().build();

        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }
    
    @GetMapping("/split")
    public ResponseEntity<?> getSplitAmounts(
            @PathVariable String shareCode,
            @PathVariable Long itemId) {

        try {
            return ResponseEntity.ok(
                    claimService.getSharedAmounts(
                            shareCode, itemId)
            );

        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }
}