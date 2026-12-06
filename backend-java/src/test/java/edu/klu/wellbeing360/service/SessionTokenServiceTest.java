package edu.klu.wellbeing360.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.klu.wellbeing360.repository.UserRepository;
import edu.klu.wellbeing360.security.JwtAuthFilter;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class SessionTokenServiceTest {
    private static final String SECRET = "a-test-secret-with-at-least-32-bytes";

    @Test
    void issuesNodeCompatibleSignedCookieAndLoadsUserFromDatabase() throws Exception {
        UserRepository users = mock(UserRepository.class);
        when(users.findById(anyString())).thenReturn(Optional.empty());
        ObjectMapper mapper = new ObjectMapper();
        SessionTokenService service = new SessionTokenService(
                mapper, new JwtAuthFilter(users, mapper, SECRET),
                SECRET, "wellbeing360_session", "", "");
        MockHttpServletResponse response = new MockHttpServletResponse();

        service.issue("cuser123", response);

        String header = response.getHeader("Set-Cookie");
        assertNotNull(header);
        assertTrue(header.contains("HttpOnly"));
        assertTrue(header.contains("SameSite=Lax"));
        String token = header.substring("wellbeing360_session=".length(), header.indexOf(';'));
        String[] parts = token.split("\\.");
        assertEquals(2, parts.length);
        byte[] expected = hmac(parts[0]);
        assertTrue(java.security.MessageDigest.isEqual(expected, Base64.getUrlDecoder().decode(parts[1])));
        Map<String, Object> payload = new ObjectMapper().readValue(
                Base64.getUrlDecoder().decode(parts[0]), new TypeReference<>() {});
        assertEquals("cuser123", payload.get("userId"));
        assertTrue(((Number) payload.get("expiresAt")).longValue() > System.currentTimeMillis() / 1000);
        assertEquals(16, Base64.getUrlDecoder().decode((String) payload.get("nonce")).length);

        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setCookies(new Cookie("wellbeing360_session", token));
        assertTrue(service.currentUser(request).isEmpty());
        verify(users).findById("cuser123");
    }

    @Test
    void rejectsTamperedCookieBeforeDatabaseLookup() {
        UserRepository users = mock(UserRepository.class);
        ObjectMapper mapper = new ObjectMapper();
        SessionTokenService service = new SessionTokenService(
                mapper, new JwtAuthFilter(users, mapper, SECRET),
                SECRET, "wellbeing360_session", "", "");
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setCookies(new Cookie("wellbeing360_session", "eyJ1c2VySWQiOiJ1In0.invalid"));

        assertFalse(service.currentUser(request).isPresent());
        verify(users, org.mockito.Mockito.never()).findById(anyString());
    }

    private static byte[] hmac(String encodedPayload) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return mac.doFinal(encodedPayload.getBytes(StandardCharsets.US_ASCII));
    }
}
