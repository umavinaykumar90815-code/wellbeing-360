package edu.klu.wellbeing360.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import edu.klu.wellbeing360.domain.PasswordResetToken;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.PasswordResetTokenRepository;
import edu.klu.wellbeing360.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

class PasswordResetServiceTest {
    private UserRepository users;
    private PasswordResetTokenRepository resetTokens;
    private PasswordResetDelivery delivery;
    private PasswordResetService service;

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        resetTokens = mock(PasswordResetTokenRepository.class);
        delivery = mock(PasswordResetDelivery.class);
        service = new PasswordResetService(users, resetTokens, delivery, new IdGenerator());
    }

    @Test
    void forgotPasswordEmailsRawTokenButPersistsOnlyItsHashForStudents() throws Exception {
        LocalDateTime now = LocalDateTime.now();
        User student = new User("student-1", "student@example.com", "Student", "old-hash",
                Role.STUDENT, now, now);
        when(delivery.isConfigured()).thenReturn(true);
        when(users.findByEmail("student@example.com")).thenReturn(Optional.of(student));
        when(resetTokens.findAllByUserIdAndUsedAtIsNull(student.getId())).thenReturn(List.of());
        AtomicReference<String> sentToken = new AtomicReference<>();
        org.mockito.Mockito.doAnswer(invocation -> {
            sentToken.set(invocation.getArgument(1));
            return null;
        }).when(delivery).sendResetLink(org.mockito.ArgumentMatchers.eq("student@example.com"),
                org.mockito.ArgumentMatchers.anyString());

        PasswordResetService.ResetRequestResult result = service.requestReset(" Student@Example.com ");

        ArgumentCaptor<PasswordResetToken> tokenCaptor = ArgumentCaptor.forClass(PasswordResetToken.class);
        verify(resetTokens).save(tokenCaptor.capture());
        assertTrue(sentToken.get() != null && !sentToken.get().isBlank());
        assertEquals(sentToken.get(), result.resetToken());
        assertEquals(15, result.expiresInMinutes());
        assertEquals("Password reset verification generated.", result.message());
        assertEquals(hash(sentToken.get()), tokenCaptor.getValue().getTokenHash());
        assertNotEquals(sentToken.get(), tokenCaptor.getValue().getTokenHash());
        assertEquals(student.getId(), tokenCaptor.getValue().getUserId());
    }

    @Test
    void resetChangesPasswordAndAtomicallyConsumesValidToken() throws Exception {
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
        User student = new User("student-1", "student@example.com", "Student", "old-hash",
                Role.STUDENT, now, now);
        String rawToken = "one-time-reset-token";
        PasswordResetToken token = new PasswordResetToken("reset-1", student.getId(), hash(rawToken),
                now.plusMinutes(10), now);
        when(resetTokens.findByTokenHash(hash(rawToken))).thenReturn(Optional.of(token));
        when(users.findByEmail(student.getEmail())).thenReturn(Optional.of(student));
        when(resetTokens.consumeIfUnusedAndUnexpired(any(), any())).thenReturn(1);
        when(users.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        service.resetPassword(student.getEmail(), rawToken, "NewStrongPass8");

        assertTrue(new BCryptPasswordEncoder().matches("NewStrongPass8", student.getPasswordHash()));
        verify(resetTokens).consumeIfUnusedAndUnexpired(eq("reset-1"), any(LocalDateTime.class));
        verify(users).save(student);
    }

    private String hash(String token) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest(token.getBytes(StandardCharsets.UTF_8)));
    }
}
