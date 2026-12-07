package edu.klu.wellbeing360.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.klu.wellbeing360.domain.ActivityCategory;
import edu.klu.wellbeing360.domain.ActivitySession;
import edu.klu.wellbeing360.domain.Registration;
import edu.klu.wellbeing360.domain.RegistrationStatus;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.ActivitySessionRepository;
import edu.klu.wellbeing360.repository.RegistrationRepository;
import edu.klu.wellbeing360.repository.UserRepository;
import edu.klu.wellbeing360.service.CheckInCodeService;
import edu.klu.wellbeing360.service.IdGenerator;
import edu.klu.wellbeing360.service.SessionTokenService;
import edu.klu.wellbeing360.security.JwtAuthFilter;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

class SessionControllerAcceptanceTest {
    @Test
    void T02_calendarListsCategoryFilteredSessionsAndSeatWaitlistCounts() {
        ActivitySessionRepository sessions = mock(ActivitySessionRepository.class);
        RegistrationRepository registrations = mock(RegistrationRepository.class);
        UserRepository users = mock(UserRepository.class);
        String secret = "a-session-test-secret-with-32-bytes";
        ObjectMapper mapper = new ObjectMapper();
        SessionTokenService tokens = new SessionTokenService(
                mapper, new JwtAuthFilter(users, mapper, secret),
                secret, "wellbeing360_session", "", "");
        MockHttpServletRequest request = new MockHttpServletRequest();
        LocalDateTime startsAt = LocalDateTime.now().plusDays(2);
        ActivitySession yoga = new ActivitySession("yoga", "yoga", "Morning Yoga", "",
                ActivityCategory.YOGA, startsAt, 45, 5, "Studio", "operator",
                LocalDateTime.now());
        User student = new User("student", "student@example.test", "Student", "hash",
                Role.STUDENT, LocalDateTime.now(), LocalDateTime.now());
        Registration registered = new Registration("r1", "student", "yoga",
                RegistrationStatus.REGISTERED, null, LocalDateTime.now());
        Registration waitlisted = new Registration("r2", "other", "yoga",
                RegistrationStatus.WAITLISTED, 1, LocalDateTime.now());
        when(users.findById("student")).thenReturn(java.util.Optional.of(student));
        request.addHeader("Authorization",
                "Bearer " + tokens.issue("student", new org.springframework.mock.web.MockHttpServletResponse()));
        when(sessions.findAllByCategoryOrderByStartsAtAsc(ActivityCategory.YOGA))
                .thenReturn(List.of(yoga));
        when(registrations.findAllByActivitySessionId("yoga"))
                .thenReturn(List.of(registered, waitlisted));

        SessionController controller = new SessionController(
                sessions, registrations, tokens, new IdGenerator(),
                new CheckInCodeService(secret));

        List<Map<String, Object>> result = controller.list("YOGA", request);

        assertEquals(1, result.size());
        assertEquals("yoga", result.getFirst().get("id"));
        assertEquals(1L, result.getFirst().get("registeredCount"));
        assertEquals(1L, result.getFirst().get("waitlistCount"));
        assertEquals(4L, result.getFirst().get("spotsRemaining"));
    }
}
