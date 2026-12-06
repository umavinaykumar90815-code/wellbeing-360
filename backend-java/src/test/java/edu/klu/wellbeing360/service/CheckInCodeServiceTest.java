package edu.klu.wellbeing360.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class CheckInCodeServiceTest {
    @Test
    void acceptsCurrentAndPreviousMinuteBucketsOnly() {
        CheckInCodeService service = new CheckInCodeService("a-test-secret-with-at-least-32-bytes");
        long boundary = 120_000L;
        String previousMinute = service.code("session-1", "S-42", boundary - 1);
        String oldCode = service.code("session-1", "S-42", boundary - 60_001);

        assertTrue(service.verify("session-1", "S-42", previousMinute, boundary));
        assertFalse(service.verify("session-1", "S-42", oldCode, boundary));
    }
}
