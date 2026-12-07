package edu.klu.wellbeing360.service;

import edu.klu.wellbeing360.domain.AdminAuditLog;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.AdminAuditLogRepository;
import edu.klu.wellbeing360.repository.PasswordResetTokenRepository;
import edu.klu.wellbeing360.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AdminAccountService {
    private final UserRepository users;
    private final AdminAuditLogRepository auditLogs;
    private final PasswordResetTokenRepository resetTokens;
    private final IdGenerator ids;
    private final BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder();

    public AdminAccountService(UserRepository users, AdminAuditLogRepository auditLogs,
                               PasswordResetTokenRepository resetTokens, IdGenerator ids) {
        this.users = users;
        this.auditLogs = auditLogs;
        this.resetTokens = resetTokens;
        this.ids = ids;
    }

    @Transactional(readOnly = true)
    public List<User> listUsers() {
        return users.findAllByOrderByCreatedAtDesc();
    }

    @Transactional
    public User provisionStaff(User admin, String fullName, String submittedEmail,
                               String password, Role role) {
        if (role != Role.OPERATOR && role != Role.REVIEWER) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Only operator and reviewer accounts can be provisioned.");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Password must not exceed 72 UTF-8 bytes.");
        }
        String email = submittedEmail.trim().toLowerCase(Locale.ROOT);
        if (users.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "An account with this email already exists.");
        }

        LocalDateTime now = LocalDateTime.now();
        User staff = new User(ids.cuid(), email, fullName.trim(), bcrypt.encode(password), role, now, now);
        try {
            users.saveAndFlush(staff);
        } catch (DataIntegrityViolationException exception) {
            if (users.existsByEmail(email)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "An account with this email already exists.");
            }
            throw exception;
        }
        auditLogs.save(new AdminAuditLog(ids.cuid(), admin.getEmail(), "STAFF_ACCOUNT_CREATED",
                staff.getEmail(), staff.getRole(), role + " account provisioned.", now));
        return staff;
    }

    @Transactional
    public User updateUser(User admin, String userId, Role requestedRole, Boolean requestedActive) {
        if (requestedRole == null && requestedActive == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Provide a role or active status to update.");
        }
        if (Role.ADMIN == requestedRole) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Administrator access can only be provisioned during startup.");
        }

        User target = users.findById(userId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found."));
        if (target.getRole() == Role.ADMIN || target.getId().equals(admin.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Administrator accounts cannot be changed through this endpoint.");
        }

        Role originalRole = target.getRole();
        boolean originalActive = target.isActive();
        if (requestedRole != null) {
            target.setRole(requestedRole);
        }
        if (requestedActive != null) {
            target.setActive(requestedActive);
        }
        LocalDateTime now = LocalDateTime.now();
        target.setUpdatedAt(now);
        users.save(target);

        String action;
        if (originalRole != target.getRole() && originalActive != target.isActive()) {
            action = "USER_ROLE_AND_STATUS_UPDATED";
        } else if (originalRole != target.getRole()) {
            action = "USER_ROLE_UPDATED";
        } else if (originalActive != target.isActive()) {
            action = target.isActive() ? "ACCOUNT_REACTIVATED" : "ACCOUNT_SUSPENDED";
        } else {
            action = "USER_STATUS_UPDATED";
        }
        String details = "Role: " + originalRole + " -> " + target.getRole()
                + "; active: " + originalActive + " -> " + target.isActive() + ".";
        auditLogs.save(new AdminAuditLog(ids.cuid(), admin.getEmail(), action, target.getEmail(),
                target.getRole(), details, now));
        return target;
    }

    @Transactional
    public void resetPassword(User admin, String userId, String newPassword) {
        if (newPassword.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Password must not exceed 72 UTF-8 bytes.");
        }
        User target = users.findById(userId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found."));
        if (target.getRole() == Role.ADMIN || target.getId().equals(admin.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Administrator accounts cannot be changed through this endpoint.");
        }

        LocalDateTime now = LocalDateTime.now();
        target.setPasswordHash(bcrypt.encode(newPassword));
        target.setUpdatedAt(now);
        users.save(target);
        resetTokens.findAllByUserIdAndUsedAtIsNull(target.getId())
                .forEach(token -> token.setUsedAt(now));
        auditLogs.save(new AdminAuditLog(ids.cuid(), admin.getEmail(), "STAFF_PASSWORD_RESET",
                target.getEmail(), target.getRole(), "Password reset by an administrator.", now));
    }

    @Transactional(readOnly = true)
    public List<AdminAuditLog> listAuditLogs() {
        return auditLogs.findTop50ByOrderByCreatedAtDesc();
    }
}
