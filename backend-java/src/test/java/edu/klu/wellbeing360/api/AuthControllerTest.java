package edu.klu.wellbeing360.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.UserRepository;
import edu.klu.wellbeing360.security.JwtAuthFilter;
import edu.klu.wellbeing360.service.IdGenerator;
import edu.klu.wellbeing360.service.SessionTokenService;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.server.ResponseStatusException;

class AuthControllerTest {
    private static final String SECRET = "a-registration-test-secret-with-32-bytes";
    private UserRepository users;
    private AuthController controller;

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        ObjectMapper mapper = new ObjectMapper();
        SessionTokenService tokens = new SessionTokenService(
                mapper,
                new JwtAuthFilter(users, mapper, SECRET),
                SECRET,
                "wellbeing360_session",
                "",
                "");
        controller = new AuthController(users, tokens, new IdGenerator());
    }

    @Test
    void T01_validLoginSucceedsAndInvalidLoginUsesExactMessage() {
        String encodedPassword = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder()
                .encode("StrongPass8");
        User user = new User("student-1", "person@example.com", "Student", encodedPassword,
                Role.STUDENT, java.time.LocalDateTime.now(), java.time.LocalDateTime.now());
        when(users.findByEmail("person@example.com"))
                .thenReturn(java.util.Optional.of(user));

        var response = controller.login(
                new AuthController.LoginRequest("person@example.com", "StrongPass8"),
                new MockHttpServletResponse());
        assertEquals(Role.STUDENT, response.get("role"));
        assertNotNull(response.get("token"));

        ResponseStatusException exception = org.junit.jupiter.api.Assertions.assertThrows(
                ResponseStatusException.class,
                () -> controller.login(
                        new AuthController.LoginRequest("person@example.com", "wrong"),
                        new MockHttpServletResponse()));
        assertEquals(HttpStatus.UNAUTHORIZED, exception.getStatusCode());
        assertEquals("Email or password wrong", exception.getReason());
    }

    @Test
    void registersNormalizedStudentAndReturnsLoginResponseWithToken() {
        when(users.existsByEmail("person@example.com")).thenReturn(false);
        when(users.saveAndFlush(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        MockHttpServletResponse servletResponse = new MockHttpServletResponse();

        var response = controller.register(
                new AuthController.RegistrationRequest(
                        "  Person@Example.com  ", "StrongPass8", "  New Student  "),
                servletResponse);

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals(5, response.getBody().size());
        assertEquals("person@example.com", response.getBody().get("email"));
        assertEquals(Role.STUDENT, response.getBody().get("role"));
        assertTrue(response.getBody().containsKey("pseudonymToken"));

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(users).saveAndFlush(userCaptor.capture());
        User user = userCaptor.getValue();
        assertEquals(user.getId(), response.getBody().get("id"));
        assertEquals("person@example.com", user.getEmail());
        assertEquals("New Student", user.getFullName());
        assertEquals(Role.STUDENT, user.getRole());
        assertTrue(new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder()
                .matches("StrongPass8", user.getPasswordHash()));
        assertNotNull(user.getId());
        String cookie = servletResponse.getHeader("Set-Cookie");
        assertNotNull(cookie);
        String cookieToken = cookie.substring(
                "wellbeing360_session=".length(), cookie.indexOf(';'));
        assertEquals(cookieToken, response.getBody().get("token"));
    }

    @Test
    void returnsExactConflictWhenEmailAlreadyExists() {
        when(users.existsByEmail("person@example.com")).thenReturn(true);

        var response = controller.register(
                new AuthController.RegistrationRequest(
                        "Person@Example.com", "StrongPass8", "New Student"),
                new MockHttpServletResponse());

        assertEquals(HttpStatus.CONFLICT, response.getStatusCode());
        assertEquals(
                Map.of("message", "An account with this email already exists."),
                response.getBody());
        verify(users, never()).saveAndFlush(any(User.class));
    }

    @Test
    void reportsConflictWhenEmailIsClaimedBetweenCheckAndInsert() {
        when(users.existsByEmail("person@example.com")).thenReturn(false, true);
        when(users.saveAndFlush(any(User.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate email"));

        var response = controller.register(
                new AuthController.RegistrationRequest(
                        "Person@Example.com", "StrongPass8", "New Student"),
                new MockHttpServletResponse());

        assertEquals(HttpStatus.CONFLICT, response.getStatusCode());
        assertEquals(
                Map.of("message", "An account with this email already exists."),
                response.getBody());
        verify(users).saveAndFlush(any(User.class));
    }

    @Test
    void registrationRequestEnforcesRequiredFieldsAndMinimumPasswordLength() {
        try (var validatorFactory = jakarta.validation.Validation.buildDefaultValidatorFactory()) {
            var validator = validatorFactory.getValidator();
            var violations = validator.validate(
                    new AuthController.RegistrationRequest(" ", "short", " "));

            assertTrue(violations.stream().anyMatch(
                    violation -> violation.getPropertyPath().toString().equals("email")));
            assertTrue(violations.stream().anyMatch(
                    violation -> violation.getPropertyPath().toString().equals("password")));
            assertTrue(violations.stream().anyMatch(
                    violation -> violation.getPropertyPath().toString().equals("fullName")));
        }
    }

    @Test
    void anyLoginAttemptForSuspendedAccountReturnsForbiddenMessage() {
        String encodedPassword = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder()
                .encode("StrongPass8");
        User suspended = new User("student-1", "person@example.com", "Student", encodedPassword,
                Role.STUDENT, java.time.LocalDateTime.now(), java.time.LocalDateTime.now());
        suspended.setActive(false);
        when(users.findByEmail("person@example.com")).thenReturn(java.util.Optional.of(suspended));

        ResponseStatusException exception = org.junit.jupiter.api.Assertions.assertThrows(
                ResponseStatusException.class,
                () -> controller.login(new AuthController.LoginRequest("person@example.com", "wrong-password"),
                        new MockHttpServletResponse()));

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatusCode());
        assertEquals(JwtAuthFilter.ACCOUNT_SUSPENDED_MESSAGE, exception.getReason());
    }

    @Test
    void registrationJsonRejectsSuppliedRoleInsteadOfAcceptingPrivilegeInput() {
        ObjectMapper strictMapper = new ObjectMapper()
                .enable(com.fasterxml.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);

        org.junit.jupiter.api.Assertions.assertThrows(
                com.fasterxml.jackson.databind.exc.UnrecognizedPropertyException.class,
                () -> strictMapper.readValue(
                        "{\"email\":\"student@example.com\",\"password\":\"StrongPass8\","
                                + "\"fullName\":\"Student\",\"role\":\"ADMIN\"}",
                        AuthController.RegistrationRequest.class));
    }
}
