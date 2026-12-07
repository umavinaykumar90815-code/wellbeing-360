package edu.klu.wellbeing360.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.UserRepository;
import edu.klu.wellbeing360.service.SessionTokenService;
import java.time.LocalDateTime;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockFilterChain;

class JwtAuthFilterTest {
    private static final String SECRET = "a-protected-request-test-secret-with-32-bytes";

    @Test
    void suspendedUserWithValidSessionGetsForbiddenOnProtectedRequest() throws Exception {
        UserRepository users = mock(UserRepository.class);
        ObjectMapper mapper = new ObjectMapper();
        JwtAuthFilter filter = new JwtAuthFilter(users, mapper, SECRET);
        SessionTokenService tokens = new SessionTokenService(mapper, filter, SECRET,
                "wellbeing360_session", "", "");
        User suspended = new User("student-1", "student@example.com", "Student", "hash", Role.STUDENT,
                LocalDateTime.now(), LocalDateTime.now());
        suspended.setActive(false);
        when(users.findById("student-1")).thenReturn(Optional.of(suspended));
        MockHttpServletResponse tokenResponse = new MockHttpServletResponse();
        String token = tokens.issue("student-1", tokenResponse);
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/sessions");
        request.addHeader("Authorization", "Bearer " + token);
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request, response, chain);

        assertEquals(403, response.getStatus());
        assertEquals("application/json;charset=UTF-8", response.getContentType());
        assertEquals(JwtAuthFilter.ACCOUNT_SUSPENDED_MESSAGE,
                mapper.readTree(response.getContentAsString()).get("error").asText());
        assertNull(chain.getRequest());
        verify(users).findById("student-1");
    }

    @Test
    void suspendedUserCanReachPasswordResetEntryPoint() throws Exception {
        UserRepository users = mock(UserRepository.class);
        ObjectMapper mapper = new ObjectMapper();
        JwtAuthFilter filter = new JwtAuthFilter(users, mapper, SECRET);
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/auth/forgot-password");
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request, response, chain);

        assertEquals(200, response.getStatus());
        verifyNoInteractions(users);
    }
}
