package com.splitbite.controller;

import java.util.Map;
import java.util.NoSuchElementException;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import com.splitbite.entity.ItemClaim;
import com.splitbite.service.ItemClaimService;
import com.splitbite.service.BillAccessService;

@RestController
@RequestMapping("/api/bills/{shareCode}/items/{itemId}/claims")
public class ItemClaimController {

    private final ItemClaimService claimService;
    private final BillAccessService access;

    public ItemClaimController(ItemClaimService claimService, BillAccessService access) {
        this.claimService = claimService;
        this.access = access;
    }

    @PostMapping
    public ResponseEntity<?> claimItem(
            @PathVariable String shareCode,
            @PathVariable Long itemId,
            @RequestHeader(value = "X-Participant-Token", required = false) String token,
            @RequestBody Map<String, Long> request) {

        try {
            Long participantId = request.get("participantId");

            if (participantId == null) {
                return ResponseEntity.badRequest().build();
            }
            access.requireParticipant(shareCode, participantId, token);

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
            @PathVariable Long participantId,
            @RequestHeader(value = "X-Participant-Token", required = false) String token) {

        try {
            access.requireParticipant(shareCode, participantId, token);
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
