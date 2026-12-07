package edu.klu.wellbeing360.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import edu.klu.wellbeing360.domain.ActivityCategory;
import edu.klu.wellbeing360.domain.ActivitySession;
import edu.klu.wellbeing360.domain.Registration;
import edu.klu.wellbeing360.domain.RegistrationStatus;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.ActivitySessionRepository;
import edu.klu.wellbeing360.repository.RegistrationRepository;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class RegistrationServiceTest {
    private static final String STUDENT_ID = "student-1";
    private static final String SESSION_ID = "session-1";
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 7, 12, 0);

    @Mock
    private ActivitySessionRepository sessions;
    @Mock
    private RegistrationRepository registrations;

    private RegistrationService service;

    @BeforeEach
    void setUp() {
        service = new RegistrationService(sessions, registrations, new IdGenerator());
        when(sessions.findByIdForUpdate(SESSION_ID)).thenReturn(Optional.of(activitySession()));
        when(registrations.saveAndFlush(any(Registration.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void registersStudentWhenCapacityIsAvailable() {
        when(registrations.findByUserIdAndActivitySessionId(STUDENT_ID, SESSION_ID))
                .thenReturn(Optional.empty());
        when(registrations.countByActivitySessionIdAndStatus(
                SESSION_ID, RegistrationStatus.REGISTERED)).thenReturn(0L);

        Registration result = service.register(student(), SESSION_ID);

        assertEquals(RegistrationStatus.REGISTERED, result.getStatus());
        assertNull(result.getWaitlistPosition());
    }

    @Test
    void T03_registeredStudentCanCancelTheirSpot() {
        when(registrations.findByUserIdAndActivitySessionId(STUDENT_ID, SESSION_ID))
                .thenReturn(Optional.empty());
        when(registrations.countByActivitySessionIdAndStatus(
                SESSION_ID, RegistrationStatus.REGISTERED)).thenReturn(0L);

        Registration registered = service.register(student(), SESSION_ID);
        when(registrations.findByUserIdAndActivitySessionId(STUDENT_ID, SESSION_ID))
                .thenReturn(Optional.of(registered));
        when(registrations.findWaitlisted(SESSION_ID, RegistrationStatus.WAITLISTED))
                .thenReturn(new ArrayList<>());

        service.cancel(student(), SESSION_ID);

        assertEquals(RegistrationStatus.CANCELLED, registered.getStatus());
        assertNull(registered.getWaitlistPosition());
    }

    @Test
    void T04_fullSessionWaitlistsAndPromotesEarliestStudentOnCancellation() {
        Registration earliest = new Registration(
                "queued-1", "another-student", SESSION_ID,
                RegistrationStatus.WAITLISTED, 1, NOW);
        ArrayList<Registration> queue = new ArrayList<>(java.util.List.of(earliest));
        when(registrations.findByUserIdAndActivitySessionId(STUDENT_ID, SESSION_ID))
                .thenReturn(Optional.empty());
        when(registrations.countByActivitySessionIdAndStatus(
                SESSION_ID, RegistrationStatus.REGISTERED)).thenReturn(5L);
        when(registrations.findWaitlisted(SESSION_ID, RegistrationStatus.WAITLISTED))
                .thenReturn(queue);

        Registration waitlisted = service.register(student(), SESSION_ID);

        assertEquals(RegistrationStatus.WAITLISTED, waitlisted.getStatus());
        assertEquals(2, waitlisted.getWaitlistPosition());
        queue.add(waitlisted);

        User registeredStudent = new User("registered-student", "registered@example.test",
                "Registered Student", "hash", Role.STUDENT, NOW, NOW);
        Registration registered = new Registration(
                "registered-1", registeredStudent.getId(), SESSION_ID,
                RegistrationStatus.REGISTERED, null, NOW);
        when(registrations.findByUserIdAndActivitySessionId(
                registeredStudent.getId(), SESSION_ID)).thenReturn(Optional.of(registered));
        service.cancel(registeredStudent, SESSION_ID);

        assertEquals(RegistrationStatus.REGISTERED, earliest.getStatus());
        assertNull(earliest.getWaitlistPosition());
        assertEquals(RegistrationStatus.WAITLISTED, waitlisted.getStatus());
        assertEquals(1, waitlisted.getWaitlistPosition());
    }

    @Test
    void T04_cancellingRegisteredSpotPromotesEarliestWaitlistedStudent() {
        Registration registered = new Registration(
                "registered-1", STUDENT_ID, SESSION_ID, RegistrationStatus.REGISTERED, null, NOW);
        Registration earliest = new Registration(
                "queued-1", "another-student", SESSION_ID, RegistrationStatus.WAITLISTED, 1, NOW);
        when(registrations.findByUserIdAndActivitySessionId(STUDENT_ID, SESSION_ID))
                .thenReturn(Optional.of(registered));
        when(registrations.findWaitlisted(SESSION_ID, RegistrationStatus.WAITLISTED))
                .thenReturn(new ArrayList<>(java.util.List.of(earliest)));

        service.cancel(student(), SESSION_ID);

        assertEquals(RegistrationStatus.CANCELLED, registered.getStatus());
        assertEquals(RegistrationStatus.REGISTERED, earliest.getStatus());
        assertNull(earliest.getWaitlistPosition());
    }

    private static User student() {
        return new User(STUDENT_ID, "student@example.test", "Test Student", "hash",
                Role.STUDENT, NOW, NOW);
    }

    private static ActivitySession activitySession() {
        return new ActivitySession(SESSION_ID, "session", "Session", "Description",
                ActivityCategory.YOGA, NOW.plusDays(1), 30, 5, "Campus", "operator-1", NOW);
    }
}
