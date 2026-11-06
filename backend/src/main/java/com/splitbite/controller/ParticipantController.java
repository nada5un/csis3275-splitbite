package com.splitbite.controller;

import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import com.splitbite.entity.Participant;
import com.splitbite.service.ParticipantService;
import com.splitbite.service.BillAccessService;
import com.splitbite.service.AccessTokens;

@RestController
@RequestMapping("/api/bills/{shareCode}/participants")
public class ParticipantController {

    private final ParticipantService participantService;
    private final BillAccessService access;

    public ParticipantController(ParticipantService participantService, BillAccessService access) {
        this.participantService = participantService;
        this.access = access;
    }

    @PostMapping
    public ResponseEntity<?> joinBill(
            @PathVariable String shareCode,
            @RequestHeader(value = "X-Host-Token", required = false) String hostToken,
            @RequestBody Map<String, String> request) {

        String name = request.get("name");

        if (name == null || name.isBlank() || name.trim().length() > 100) {
            return ResponseEntity.badRequest().body(
                    Map.of("error", "Participant name is required")
            );
        }

        try {
            boolean host = hostToken != null && !hostToken.isBlank();
            if (host) access.requireHost(shareCode, hostToken);
            String token = host ? hostToken : AccessTokens.issue();
            Participant participant =
                    host ? participantService.joinHost(shareCode, name, AccessTokens.hash(token))
                            : participantService.joinBill(shareCode, name, AccessTokens.hash(token));

            return ResponseEntity.ok(Map.of(
                    "id", participant.getId(),
                    "name", participant.getName(),
                    "billId", participant.getBillId(),
                    "participantToken", token
            ));

        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @GetMapping
    public ResponseEntity<?> getParticipants(
            @PathVariable String shareCode) {

        try {
            List<Participant> participants =
                    participantService.getParticipants(shareCode);

            return ResponseEntity.ok(
                    participants.stream()
                            .map(p -> Map.of(
                                    "id", p.getId(),
                                    "name", p.getName(),
                                    "billId", p.getBillId()
                            ))
                            .toList()
            );

        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(@PathVariable String shareCode,
            @RequestHeader(value = "X-Participant-Token", required = false) String token) {
        try {
            Participant person = access.currentParticipant(shareCode, token);
            return ResponseEntity.ok(Map.of("id", person.getId(), "name", person.getName(), "billId", person.getBillId()));
        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @DeleteMapping("/{participantId}")
    public ResponseEntity<Void> removeParticipant(@PathVariable String shareCode,
            @PathVariable Long participantId,
            @RequestHeader(value = "X-Host-Token", required = false) String token) {
        try {
            access.requireHost(shareCode, token);
            participantService.removeParticipant(shareCode, participantId);
            return ResponseEntity.noContent().build();
        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }
}
