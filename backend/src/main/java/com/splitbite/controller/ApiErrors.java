package com.splitbite.controller;

import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
public class ApiErrors {
    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<?> accessError(ResponseStatusException error) {
        return ResponseEntity.status(error.getStatusCode()).body(Map.of("error", error.getReason() == null ? "Request denied" : error.getReason()));
    }

    @ExceptionHandler({ClassCastException.class, HttpMessageNotReadableException.class})
    ResponseEntity<?> malformedInput(Exception error) {
        return ResponseEntity.badRequest().body(Map.of("error", "Invalid request details"));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<?> conflictingWrite(DataIntegrityViolationException error) {
        return ResponseEntity.status(409).body(Map.of("error", "The bill changed. Refresh before trying again."));
    }
}
