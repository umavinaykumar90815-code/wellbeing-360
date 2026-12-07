package edu.klu.wellbeing360.service;

import edu.klu.wellbeing360.domain.PasswordResetToken;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.PasswordResetTokenRepository;
import edu.klu.wellbeing360.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class PasswordResetService {
    private static final long TOKEN_LIFETIME_MINUTES = 15;
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final BCryptPasswordEncoder BCRYPT = new BCryptPasswordEncoder();
    private final UserRepository users;
    private final PasswordResetTokenRepository resetTokens;
    private final PasswordResetDelivery delivery;
    private final IdGenerator ids;

    public PasswordResetService(UserRepository users, PasswordResetTokenRepository resetTokens,
                                PasswordResetDelivery delivery, IdGenerator ids) {
        this.users = users;
        this.resetTokens = resetTokens;
        this.delivery = delivery;
        this.ids = ids;
    }

    @Transactional
    public ResetRequestResult requestReset(String submittedEmail) {
        String email = submittedEmail.trim().toLowerCase(Locale.ROOT);
        User user = users.findByEmail(email).orElse(null);
        if (user != null && user.getRole() != Role.STUDENT) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Staff and Admin password resets must be performed via the Admin Gateway.");
        }
        if (user == null || !user.isActive()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                    "No student account found with that email.");
        }

        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
        resetTokens.findAllByUserIdAndUsedAtIsNull(user.getId()).forEach(token -> token.setUsedAt(now));
        byte[] randomToken = new byte[32];
        RANDOM.nextBytes(randomToken);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(randomToken);
        resetTokens.save(new PasswordResetToken(ids.cuid(), user.getId(), hash(token),
                now.plusMinutes(TOKEN_LIFETIME_MINUTES), now));
        if (delivery.isConfigured()) {
            try {
                delivery.sendResetLink(email, token);
            } catch (RuntimeException exception) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                        "Password reset delivery is temporarily unavailable.");
            }
        }
        return new ResetRequestResult("Password reset verification generated.", token,
                (int) TOKEN_LIFETIME_MINUTES);
    }

    @Transactional
    public void resetPassword(String submittedEmail, String rawToken, String newPassword) {
        if (newPassword.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Password must not exceed 72 UTF-8 bytes.");
        }
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
        String email = submittedEmail.trim().toLowerCase(Locale.ROOT);
        User user = users.findByEmail(email).orElse(null);
        if (user != null && user.getRole() != Role.STUDENT) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Staff and Admin password resets must be performed via the Admin Gateway.");
        }
        if (user == null || !user.isActive()) {
            throw invalidResetToken();
        }
        PasswordResetToken resetToken = resetTokens.findByTokenHash(hash(rawToken)).orElse(null);
        if (resetToken == null || resetToken.getUsedAt() != null
                || !resetToken.getUserId().equals(user.getId())
                || !resetToken.getExpiresAt().isAfter(now)) {
            throw invalidResetToken();
        }
        if (resetTokens.consumeIfUnusedAndUnexpired(resetToken.getId(), now) != 1) {
            throw invalidResetToken();
        }

        user.setPasswordHash(BCRYPT.encode(newPassword));
        user.setUpdatedAt(now);
        users.save(user);
    }

    private ResponseStatusException invalidResetToken() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "The reset code is invalid or has expired.");
    }

    private String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception exception) {
            throw new IllegalStateException("Unable to hash the password reset token.", exception);
        }
    }

    public record ResetRequestResult(String message, String resetToken, int expiresInMinutes) {}
}
