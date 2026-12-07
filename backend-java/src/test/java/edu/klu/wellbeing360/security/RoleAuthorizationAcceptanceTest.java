package edu.klu.wellbeing360.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.UserRepository;
import edu.klu.wellbeing360.service.SessionTokenService;
import java.time.LocalDateTime;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.server.ResponseStatusException;

class RoleAuthorizationAcceptanceTest {
    private static final String SECRET = "a-role-authorization-test-secret-with-32-bytes";

    @Test
    void T08_nonAdminCannotPassAdminRoleCheck() {
        UserRepository users = mock(UserRepository.class);
        ObjectMapper mapper = new ObjectMapper();
        JwtAuthFilter filter = new JwtAuthFilter(users, mapper, SECRET);
        SessionTokenService tokens = new SessionTokenService(
                mapper, filter, SECRET, "wellbeing360_session", "", "");
        LocalDateTime now = LocalDateTime.now();
        User student = new User("student", "student@example.test", "Student", "hash",
                Role.STUDENT, now, now);
        when(users.findById("student")).thenReturn(Optional.of(student));
        String token = tokens.issue("student", new MockHttpServletResponse());
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer " + token);

        ResponseStatusException denied = assertThrows(
                ResponseStatusException.class,
                () -> tokens.requireRole(request, Role.ADMIN));

        assertEquals(HttpStatus.FORBIDDEN, denied.getStatusCode());
    }
}
