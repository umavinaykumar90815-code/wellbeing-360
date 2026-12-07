package edu.klu.wellbeing360.security;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.UserRepository;
import jakarta.annotation.PostConstruct;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class JwtAuthFilter extends OncePerRequestFilter {
    public static final String AUTHENTICATED_USER_ATTRIBUTE =
            JwtAuthFilter.class.getName() + ".authenticatedUser";
    public static final String SESSION_COOKIE_NAME = "wellbeing360_session";
    public static final String ACCOUNT_SUSPENDED_MESSAGE =
            "Your account has been suspended. Please contact an administrator.";

    private static final Base64.Decoder URL_DECODER = Base64.getUrlDecoder();
    private static final Base64.Encoder URL_ENCODER =
            Base64.getUrlEncoder().withoutPadding();

    private final UserRepository users;
    private final ObjectMapper objectMapper;
    private final String secret;

    public JwtAuthFilter(
            UserRepository users,
            ObjectMapper objectMapper,
            @Value("${wellbeing.auth-secret:}") String secret
    ) {
        this.users = users;
        this.objectMapper = objectMapper;
        this.secret = secret;
    }

    @PostConstruct
    void validateSecret() {
        if (secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("AUTH_SECRET must be set to at least 32 bytes.");
        }
    }

    public String signPayload(String encodedPayload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return URL_ENCODER.encodeToString(
                    mac.doFinal(encodedPayload.getBytes(StandardCharsets.US_ASCII)));
        } catch (Exception exception) {
            throw new IllegalStateException("Unable to sign the authentication token.", exception);
        }
    }

    public Optional<User> currentUser(HttpServletRequest request) {
        Object cachedUser = request.getAttribute(AUTHENTICATED_USER_ATTRIBUTE);
        if (cachedUser instanceof User user) {
            return Optional.of(user);
        }

        String token = null;
        Cookie[] cookies = request.getCookies();
        if (cookies != null) {
            for (Cookie cookie : cookies) {
                if (SESSION_COOKIE_NAME.equals(cookie.getName())) {
                    token = cookie.getValue();
                    break;
                }
            }
        }
        if (token == null) {
            String authorization = request.getHeader("Authorization");
            if (authorization != null
                    && authorization.regionMatches(true, 0, "Bearer ", 0, 7)) {
                token = authorization.substring(7).trim();
            }
        }

        String userId = token == null ? null : readUserId(token);
        return userId == null ? Optional.empty() : users.findById(userId);
    }

    private String readUserId(String token) {
        String[] parts = token.split("\\.", -1);
        if (parts.length != 2
                || !parts[0].matches("[A-Za-z0-9_-]+")
                || !parts[1].matches("[A-Za-z0-9_-]+")) {
            return null;
        }

        try {
            byte[] expected = URL_DECODER.decode(signPayload(parts[0]));
            byte[] actual = URL_DECODER.decode(parts[1]);
            if (!MessageDigest.isEqual(actual, expected)) {
                return null;
            }

            byte[] payloadBytes = URL_DECODER.decode(parts[0]);
            Map<String, Object> payload = objectMapper.readValue(
                    payloadBytes, new TypeReference<>() {});
            Object userId = payload.get("userId");
            Object expiresAt = payload.get("expiresAt");
            Object nonce = payload.get("nonce");
            if (!(userId instanceof String id)
                    || id.isEmpty()
                    || !(expiresAt instanceof Number expiry)
                    || expiry.doubleValue() != expiry.longValue()
                    || expiry.longValue() <= Instant.now().getEpochSecond()
                    || !(nonce instanceof String nonceValue)
                    || nonceValue.isEmpty()) {
                return null;
            }
            return id;
        } catch (Exception exception) {
            return null;
        }
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String path = request.getRequestURI();
        boolean authEntryPoint = "/api/auth/login".equals(path)
                || "/api/auth/register".equals(path)
                || "/api/auth/logout".equals(path)
                || "/api/auth/forgot-password".equals(path)
                || "/api/auth/reset-password".equals(path);
        if (path.startsWith("/api/")
                && !authEntryPoint
                && !"OPTIONS".equalsIgnoreCase(request.getMethod())) {
            Optional<User> authenticated = currentUser(request);
            if (authenticated.isPresent()) {
                User user = authenticated.get();
                if (!user.isActive()) {
                    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    response.setContentType("application/json");
                    response.setCharacterEncoding(StandardCharsets.UTF_8.name());
                    objectMapper.writeValue(response.getOutputStream(),
                            Map.of("error", ACCOUNT_SUSPENDED_MESSAGE));
                    return;
                }
                request.setAttribute(AUTHENTICATED_USER_ATTRIBUTE, user);
            }
        }
        filterChain.doFilter(request, response);
    }
}
