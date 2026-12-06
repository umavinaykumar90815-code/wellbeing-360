package edu.klu.wellbeing360.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.security.JwtAuthFilter;
import jakarta.annotation.PostConstruct;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SessionTokenService {
    private static final long SESSION_SECONDS = 7 * 24 * 60 * 60L;
    private static final Base64.Encoder URL_ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final SecureRandom RANDOM = new SecureRandom();

    private final ObjectMapper objectMapper;
    private final JwtAuthFilter authFilter;
    private final String secret;
    private final String cookieName;
    private final boolean production;

    public SessionTokenService(ObjectMapper objectMapper, JwtAuthFilter authFilter,
                               @Value("${wellbeing.auth-secret:}") String secret,
                               @Value("${wellbeing.cookie-name:wellbeing360_session}") String cookieName,
                               @Value("${spring.profiles.active:}") String activeProfiles,
                               @Value("${wellbeing.environment:}") String environment) {
        this.objectMapper = objectMapper;
        this.authFilter = authFilter;
        this.secret = secret;
        this.cookieName = cookieName;
        this.production = activeProfiles.contains("prod") || "production".equalsIgnoreCase(environment);
    }

    @PostConstruct
    void validateSecret() {
        if (secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("AUTH_SECRET must be set to at least 32 bytes.");
        }
    }

    public String issue(String userId, HttpServletResponse response) {
        long expiry = Instant.now().getEpochSecond() + SESSION_SECONDS;
        byte[] nonce = new byte[16];
        RANDOM.nextBytes(nonce);
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("userId", userId);
        payload.put("expiresAt", expiry);
        payload.put("nonce", URL_ENCODER.encodeToString(nonce));
        try {
            String encodedPayload = URL_ENCODER.encodeToString(objectMapper.writeValueAsBytes(payload));
            String token = encodedPayload + "." + authFilter.signPayload(encodedPayload);
            response.addHeader("Set-Cookie", ResponseCookie.from(cookieName, token)
                    .httpOnly(true).secure(production).sameSite("Lax").path("/")
                    .maxAge(SESSION_SECONDS).build().toString());
            return token;
        } catch (Exception exception) {
            throw new IllegalStateException("Unable to create the authentication token.", exception);
        }
    }

    public void clear(HttpServletResponse response) {
        response.addHeader("Set-Cookie", ResponseCookie.from(cookieName, "")
                .httpOnly(true).secure(production).sameSite("Lax").path("/")
                .maxAge(0).build().toString());
    }

    public Optional<User> currentUser(HttpServletRequest request) {
        return authFilter.currentUser(request);
    }

    public User requireUser(HttpServletRequest request) {
        return currentUser(request).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required."));
    }

    public User requireRole(HttpServletRequest request, Role... allowed) {
        User user = requireUser(request);
        for (Role role : allowed) {
            if (user.getRole() == role) return user;
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                "You are not authorized to perform this action.");
    }
}
