package edu.klu.wellbeing360.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.ActivitySessionRepository;
import edu.klu.wellbeing360.repository.AdminAuditLogRepository;
import edu.klu.wellbeing360.repository.AttendanceRecordRepository;
import edu.klu.wellbeing360.repository.PasswordResetTokenRepository;
import edu.klu.wellbeing360.repository.RegistrationRepository;
import edu.klu.wellbeing360.repository.TrainingCompletionRepository;
import edu.klu.wellbeing360.repository.UserRepository;
import edu.klu.wellbeing360.security.JwtAuthFilter;
import edu.klu.wellbeing360.service.AdminActivityService;
import edu.klu.wellbeing360.service.AdminAccountService;
import edu.klu.wellbeing360.service.IdGenerator;
import edu.klu.wellbeing360.service.SessionTokenService;
import jakarta.servlet.http.HttpServletRequest;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

class AdminControllerTest {
    @Test
    void userDirectoryReturnsExpectedEnvelopeSummaryAndNoPasswordHash() {
        ObjectMapper mapper = new ObjectMapper();
        SessionTokenService tokens = new SessionTokenService(mapper,
                new JwtAuthFilter(mock(UserRepository.class), mapper,
                        "an-admin-test-secret-that-is-long-enough"),
                "an-admin-test-secret-that-is-long-enough", "wellbeing360_session", "", "");
        UserRepository users = mock(UserRepository.class);
        AdminAccountService accounts = new AdminAccountService(users,
                mock(AdminAuditLogRepository.class), mock(PasswordResetTokenRepository.class),
                new IdGenerator());
        AdminActivityService activity = activityService(users);
        User admin = user("admin-1", "admin@example.com", Role.ADMIN, true);
        User suspendedStudent = user("student-1", "student@example.com", Role.STUDENT, false);
        when(users.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(admin, suspendedStudent));
        AdminController controller = new AdminController(tokens, accounts, activity);
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getAttribute(JwtAuthFilter.AUTHENTICATED_USER_ATTRIBUTE)).thenReturn(admin);

        Map<String, Object> response = controller.users(request);

        assertEquals(2, ((List<?>) response.get("users")).size());
        @SuppressWarnings("unchecked")
        Map<String, Object> summary = (Map<String, Object>) response.get("summary");
        assertEquals(1L, summary.get("totalStudents"));
        assertEquals(1L, summary.get("totalAdmins"));
        assertEquals(1L, summary.get("activeUsers"));
        assertEquals(1L, summary.get("suspendedUsers"));
        @SuppressWarnings("unchecked")
        Map<String, Object> serializedStudent = (Map<String, Object>) ((List<?>) response.get("users")).get(1);
        assertEquals("student@example.com", serializedStudent.get("email"));
        assertFalse(serializedStudent.containsKey("passwordHash"));
        assertFalse(serializedStudent.containsValue("secret-hash"));
    }

    @Test
    void userActivityReturnsSafeProfileAndCountsForAdmin() {
        ObjectMapper mapper = new ObjectMapper();
        UserRepository users = mock(UserRepository.class);
        SessionTokenService tokens = tokens(mapper, users);
        AdminAccountService accounts = new AdminAccountService(users,
                mock(AdminAuditLogRepository.class), mock(PasswordResetTokenRepository.class),
                new IdGenerator());
        AdminController controller = new AdminController(tokens, accounts, activityService(users));
        User admin = user("admin-1", "admin@example.com", Role.ADMIN, true);
        User target = user("student-1", "student@example.com", Role.STUDENT, true);
        when(users.findById(target.getId())).thenReturn(Optional.of(target));
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getAttribute(JwtAuthFilter.AUTHENTICATED_USER_ATTRIBUTE)).thenReturn(admin);

        Map<String, Object> response = controller.userActivity(target.getId(), request);

        @SuppressWarnings("unchecked")
        Map<String, Object> profile = (Map<String, Object>) response.get("user");
        @SuppressWarnings("unchecked")
        Map<String, Object> summary = (Map<String, Object>) response.get("summary");
        assertEquals(target.getId(), profile.get("id"));
        assertEquals(target.getEmail(), profile.get("email"));
        assertEquals(target.getUpdatedAt(), profile.get("updatedAt"));
        assertFalse(profile.containsKey("passwordHash"));
        assertEquals(0, summary.get("registrationCount"));
        assertEquals(0, summary.get("checkInCount"));
    }

    @Test
    void userActivityRejectsUnauthenticatedAndNonAdminRequests() {
        ObjectMapper mapper = new ObjectMapper();
        UserRepository users = mock(UserRepository.class);
        SessionTokenService tokens = tokens(mapper, users);
        AdminAccountService accounts = new AdminAccountService(users,
                mock(AdminAuditLogRepository.class), mock(PasswordResetTokenRepository.class),
                new IdGenerator());
        AdminController controller = new AdminController(tokens, accounts, activityService(users));

        ResponseStatusException unauthenticated = org.junit.jupiter.api.Assertions.assertThrows(
                ResponseStatusException.class,
                () -> controller.userActivity("student-1", mock(HttpServletRequest.class)));
        assertEquals(HttpStatus.UNAUTHORIZED, unauthenticated.getStatusCode());

        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getAttribute(JwtAuthFilter.AUTHENTICATED_USER_ATTRIBUTE))
                .thenReturn(user("operator-1", "operator@example.com", Role.OPERATOR, true));
        ResponseStatusException forbidden = org.junit.jupiter.api.Assertions.assertThrows(
                ResponseStatusException.class,
                () -> controller.userActivity("student-1", request));
        assertEquals(HttpStatus.FORBIDDEN, forbidden.getStatusCode());
    }

    private SessionTokenService tokens(ObjectMapper mapper, UserRepository users) {
        return new SessionTokenService(mapper,
                new JwtAuthFilter(users, mapper, "an-admin-test-secret-that-is-long-enough"),
                "an-admin-test-secret-that-is-long-enough", "wellbeing360_session", "", "");
    }

    private AdminActivityService activityService(UserRepository users) {
        return new AdminActivityService(
                users,
                mock(RegistrationRepository.class),
                mock(AttendanceRecordRepository.class),
                mock(TrainingCompletionRepository.class),
                mock(ActivitySessionRepository.class),
                mock(AdminAuditLogRepository.class));
    }

    private User user(String id, String email, Role role, boolean active) {
        LocalDateTime now = LocalDateTime.now();
        User user = new User(id, email, "Test User", "secret-hash", role, now, now);
        user.setActive(active);
        return user;
    }
}
