package edu.klu.wellbeing360.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.klu.wellbeing360.domain.ActivityCategory;
import edu.klu.wellbeing360.domain.ActivitySession;
import edu.klu.wellbeing360.domain.AttendanceRecord;
import edu.klu.wellbeing360.domain.AttendanceStatus;
import edu.klu.wellbeing360.domain.Registration;
import edu.klu.wellbeing360.domain.RegistrationStatus;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.ActivitySessionRepository;
import edu.klu.wellbeing360.repository.AttendanceRecordRepository;
import edu.klu.wellbeing360.repository.RegistrationRepository;
import edu.klu.wellbeing360.repository.UserRepository;
import edu.klu.wellbeing360.service.CheckInCodeService;
import edu.klu.wellbeing360.service.IdGenerator;
import edu.klu.wellbeing360.service.RegistrationService;
import edu.klu.wellbeing360.service.SessionTokenService;
import edu.klu.wellbeing360.security.JwtAuthFilter;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;

class RegistrationControllerAcceptanceTest {
    @Test
    void T05_attendedRegistrationShowsCheckInTimestampAndUpcomingPass() {
        UserRepository users = mock(UserRepository.class);
        String secret = "a-registration-test-secret-with-32-bytes";
        ObjectMapper mapper = new ObjectMapper();
        SessionTokenService tokens = new SessionTokenService(
                mapper, new JwtAuthFilter(users, mapper, secret),
                secret, "wellbeing360_session", "", "");
        RegistrationRepository registrations = mock(RegistrationRepository.class);
        ActivitySessionRepository sessions = mock(ActivitySessionRepository.class);
        AttendanceRecordRepository attendance = mock(AttendanceRecordRepository.class);
        MockHttpServletRequest request = new MockHttpServletRequest();
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
        LocalDateTime startsAt = now.plusDays(1);
        LocalDateTime checkedInAt = now.minusHours(1);
        User student = new User("student", "student@example.test", "Student", "hash",
                Role.STUDENT, now, now);
        ReflectionTestUtils.setField(student, "pseudonymToken", "S-1234");
        Registration registration = new Registration("registration", "student", "session",
                RegistrationStatus.REGISTERED, null, now.minusDays(1));
        ActivitySession session = new ActivitySession("session", "session", "Campus Walk", "",
                ActivityCategory.WALK, startsAt, 30, 20, "Campus", "operator", now);
        AttendanceRecord checkIn = new AttendanceRecord("attendance", "student", "session",
                AttendanceStatus.PRESENT, "operator", checkedInAt);
        when(users.findById("student")).thenReturn(Optional.of(student));
        request.addHeader("Authorization",
                "Bearer " + tokens.issue("student", new org.springframework.mock.web.MockHttpServletResponse()));
        when(registrations.findAllByUserIdOrderByRegisteredAtDesc("student"))
                .thenReturn(List.of(registration));
        when(sessions.findById("session")).thenReturn(Optional.of(session));
        when(attendance.findByUserIdAndActivitySessionId("student", "session"))
                .thenReturn(Optional.of(checkIn));

        RegistrationController controller = new RegistrationController(
                tokens, new RegistrationService(sessions, registrations, new IdGenerator()),
                registrations, sessions, attendance,
                new CheckInCodeService(secret));

        Map<String, Object> item = controller.list(request).getFirst();

        assertEquals("ATTENDED", item.get("status"));
        assertEquals(checkedInAt.toInstant(ZoneOffset.UTC), item.get("checkedInAt"));
        @SuppressWarnings("unchecked")
        Map<String, Object> pass = (Map<String, Object>) item.get("checkInPass");
        assertNotNull(pass);
        assertEquals("S-1234", pass.get("pseudonymToken"));
        assertEquals(3, ((String) pass.get("pin")).length());
    }
}
