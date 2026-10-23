package com.splitbite.controller;

import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import com.splitbite.entity.Participant;
import com.splitbite.service.ParticipantService;

@RestController
@RequestMapping("/api/bills/{shareCode}/participants")
public class ParticipantController {

    private final ParticipantService participantService;

    public ParticipantController(ParticipantService participantService) {
        this.participantService = participantService;
    }

    @PostMapping
    public ResponseEntity<?> joinBill(
            @PathVariable String shareCode,
            @RequestBody Map<String, String> request) {

        String name = request.get("name");

        if (name == null || name.isBlank()) {
            return ResponseEntity.badRequest().body(
                    Map.of("error", "Participant name is required")
            );
        }

        try {
            Participant participant =
                    participantService.joinBill(shareCode, name);

            return ResponseEntity.ok(Map.of(
                    "id", participant.getId(),
                    "name", participant.getName(),
                    "billId", participant.getBillId()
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
}