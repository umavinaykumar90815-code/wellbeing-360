package edu.klu.wellbeing360.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import edu.klu.wellbeing360.domain.AdminAuditLog;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.AdminAuditLogRepository;
import edu.klu.wellbeing360.repository.PasswordResetTokenRepository;
import edu.klu.wellbeing360.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

class AdminAccountServiceTest {
    private UserRepository users;
    private AdminAuditLogRepository auditLogs;
    private PasswordResetTokenRepository resetTokens;
    private AdminAccountService service;

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        auditLogs = mock(AdminAuditLogRepository.class);
        resetTokens = mock(PasswordResetTokenRepository.class);
        service = new AdminAccountService(users, auditLogs, resetTokens, new IdGenerator());
    }

    @Test
    void adminCanSuspendAccountAndChangeRoleWithAuditRecord() {
        LocalDateTime now = LocalDateTime.now();
        User admin = new User("admin-1", "admin@example.com", "Admin", "admin-hash",
                Role.ADMIN, now, now);
        User student = new User("student-1", "student@example.com", "Student", "student-hash",
                Role.STUDENT, now, now);
        when(users.findById(student.getId())).thenReturn(Optional.of(student));
        when(users.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(auditLogs.save(any(AdminAuditLog.class))).thenAnswer(invocation -> invocation.getArgument(0));

        User updated = service.updateUser(admin, student.getId(), Role.OPERATOR, false);

        assertEquals(Role.OPERATOR, updated.getRole());
        assertFalse(updated.isActive());
        ArgumentCaptor<AdminAuditLog> auditCaptor = ArgumentCaptor.forClass(AdminAuditLog.class);
        verify(auditLogs).save(auditCaptor.capture());
        AdminAuditLog audit = auditCaptor.getValue();
        assertEquals("admin@example.com", audit.getAdminEmail());
        assertEquals("student@example.com", audit.getTargetEmail());
        assertEquals(Role.OPERATOR, audit.getTargetRole());
        assertEquals("USER_ROLE_AND_STATUS_UPDATED", audit.getAction());
        assertFalse(audit.getDetails().contains("student-hash"));
    }

    @Test
    void adminRoleCannotBeGrantedThroughAccountManagement() {
        User admin = new User("admin-1", "admin@example.com", "Admin", "hash",
                Role.ADMIN, LocalDateTime.now(), LocalDateTime.now());
        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> service.updateUser(admin, "any-user", Role.ADMIN, null));

        assertEquals(HttpStatus.FORBIDDEN, exception.getStatusCode());
        verify(users, never()).findById("any-user");
        verify(auditLogs, never()).save(any(AdminAuditLog.class));
    }

    @Test
    void onlyAdminCanProvisionOperatorOrReviewerAndPasswordIsHashed() {
        LocalDateTime now = LocalDateTime.now();
        User admin = new User("admin-1", "admin@example.com", "Admin", "admin-hash",
                Role.ADMIN, now, now);
        when(users.existsByEmail("operator@example.com")).thenReturn(false);
        when(users.saveAndFlush(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(auditLogs.save(any(AdminAuditLog.class))).thenAnswer(invocation -> invocation.getArgument(0));

        User staff = service.provisionStaff(admin, "Operator", " Operator@Example.com ",
                "StrongPass8", Role.OPERATOR);

        assertEquals("operator@example.com", staff.getEmail());
        assertEquals(Role.OPERATOR, staff.getRole());
        assertTrue(new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder()
                .matches("StrongPass8", staff.getPasswordHash()));
        ArgumentCaptor<AdminAuditLog> auditCaptor = ArgumentCaptor.forClass(AdminAuditLog.class);
        verify(auditLogs).save(auditCaptor.capture());
        assertEquals("STAFF_ACCOUNT_CREATED", auditCaptor.getValue().getAction());
    }

    @Test
    void adminPasswordResetChangesCredentialAndWritesAuditWithoutPassword() {
        LocalDateTime now = LocalDateTime.now();
        User admin = new User("admin-1", "admin@example.com", "Admin", "admin-hash",
                Role.ADMIN, now, now);
        User student = new User("student-1", "student@example.com", "Student", "old-hash",
                Role.STUDENT, now, now);
        when(users.findById(student.getId())).thenReturn(Optional.of(student));
        when(users.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(resetTokens.findAllByUserIdAndUsedAtIsNull(student.getId())).thenReturn(java.util.List.of());
        when(auditLogs.save(any(AdminAuditLog.class))).thenAnswer(invocation -> invocation.getArgument(0));

        service.resetPassword(admin, student.getId(), "NewStrongPass8");

        assertTrue(new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder()
                .matches("NewStrongPass8", student.getPasswordHash()));
        ArgumentCaptor<AdminAuditLog> auditCaptor = ArgumentCaptor.forClass(AdminAuditLog.class);
        verify(auditLogs).save(auditCaptor.capture());
        assertEquals("STAFF_PASSWORD_RESET", auditCaptor.getValue().getAction());
        assertFalse(auditCaptor.getValue().getDetails().contains("NewStrongPass8"));
    }
}
