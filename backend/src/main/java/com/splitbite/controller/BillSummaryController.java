package com.splitbite.controller;

import java.util.NoSuchElementException;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import com.splitbite.service.BillSummaryService;

@RestController
@RequestMapping("/api/bills/{shareCode}/summary")
public class BillSummaryController {

    private final BillSummaryService summaryService;

    public BillSummaryController(BillSummaryService summaryService) {
        this.summaryService = summaryService;
    }

    @GetMapping
    public ResponseEntity<?> getSummary(
            @PathVariable String shareCode) {

        try {
            return ResponseEntity.ok(
                    summaryService.getSummary(shareCode));

        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        }
    }
}