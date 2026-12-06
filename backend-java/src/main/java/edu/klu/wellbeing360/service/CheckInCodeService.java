package edu.klu.wellbeing360.service;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class CheckInCodeService {
    private final byte[] secret;

    public CheckInCodeService(@Value("${wellbeing.auth-secret:}") String secret) {
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
    }

    public String code(String sessionId, String pseudonymToken, long timestampMillis) {
        long bucket = Math.floorDiv(timestampMillis, 60_000L);
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            byte[] digest = mac.doFinal(("wellbeing360-checkin-v1\n" + sessionId + "\n"
                    + pseudonymToken + "\n" + bucket).getBytes(StandardCharsets.UTF_8));
            long value = Integer.toUnsignedLong(ByteBuffer.wrap(digest).getInt()) % 1000;
            return String.format("%03d", value);
        } catch (Exception exception) {
            throw new IllegalStateException("Unable to generate check-in code.", exception);
        }
    }

    public boolean verify(String sessionId, String pseudonymToken, String supplied, long nowMillis) {
        if (supplied == null || !supplied.matches("\\d{3}")) return false;
        long bucket = Math.floorDiv(nowMillis, 60_000L);
        byte[] candidate = supplied.getBytes(StandardCharsets.US_ASCII);
        boolean valid = false;
        for (long checkBucket : new long[]{bucket, bucket - 1}) {
            valid = MessageDigest.isEqual(candidate,
                    code(sessionId, pseudonymToken, checkBucket * 60_000L)
                            .getBytes(StandardCharsets.US_ASCII)) || valid;
        }
        return valid;
    }

    public long expiresAt(long timestampMillis) {
        return (Math.floorDiv(timestampMillis, 60_000L) + 1) * 60_000L;
    }
}
