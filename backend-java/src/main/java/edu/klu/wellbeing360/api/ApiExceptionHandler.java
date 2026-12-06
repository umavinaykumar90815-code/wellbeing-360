package edu.klu.wellbeing360.api;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
public class ApiExceptionHandler {
    @ExceptionHandler(ResponseStatusException.class)
    org.springframework.http.ResponseEntity<Map<String, String>> handleStatus(ResponseStatusException exception) {
        return org.springframework.http.ResponseEntity.status(exception.getStatusCode())
                .body(Map.of("error", exception.getReason() == null ? "Request failed." : exception.getReason()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    org.springframework.http.ResponseEntity<Map<String, Object>> handleValidation(
            MethodArgumentNotValidException exception) {
        return org.springframework.http.ResponseEntity.badRequest().body(Map.of("error", "Invalid request.",
                "details", exception.getBindingResult().getFieldErrors().stream().map(this::fieldError).toList()));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    org.springframework.http.ResponseEntity<Map<String, String>> handleMalformedJson() {
        return org.springframework.http.ResponseEntity.badRequest()
                .body(Map.of("error", "Request body must be valid JSON."));
    }

    @ExceptionHandler(Exception.class)
    org.springframework.http.ResponseEntity<Map<String, String>> handleUnexpected(Exception exception) {
        return org.springframework.http.ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", "The request could not be completed."));
    }

    private Map<String, String> fieldError(FieldError error) {
        return Map.of("field", error.getField(), "message",
                error.getDefaultMessage() == null ? "Invalid value." : error.getDefaultMessage());
    }
}
