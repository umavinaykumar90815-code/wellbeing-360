package edu.klu.wellbeing360.api;

import edu.klu.wellbeing360.domain.AdminAuditLog;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.service.AdminAccountService;
import edu.klu.wellbeing360.service.AdminActivityService;
import edu.klu.wellbeing360.service.SessionTokenService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.EnumMap;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.http.HttpStatus;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final SessionTokenService tokens;
    private final AdminAccountService accounts;
    private final AdminActivityService activity;

    public AdminController(SessionTokenService tokens, AdminAccountService accounts,
                           AdminActivityService activity) {
        this.tokens = tokens;
        this.accounts = accounts;
        this.activity = activity;
    }

    @GetMapping("/users")
    public Map<String, Object> users(HttpServletRequest request) {
        tokens.requireRole(request, Role.ADMIN);
        List<User> users = accounts.listUsers();
        EnumMap<Role, Long> totalsByRole = new EnumMap<>(Role.class);
        for (Role role : Role.values()) {
            totalsByRole.put(role, 0L);
        }
        users.forEach(user -> totalsByRole.compute(user.getRole(), (role, total) -> total + 1));
        long activeUsers = users.stream().filter(User::isActive).count();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("users", users.stream().map(this::userJson).toList());
        result.put("summary", Map.of(
                "totalStudents", totalsByRole.get(Role.STUDENT),
                "totalOperators", totalsByRole.get(Role.OPERATOR),
                "totalReviewers", totalsByRole.get(Role.REVIEWER),
                "totalAdmins", totalsByRole.get(Role.ADMIN),
                "activeUsers", activeUsers,
                "suspendedUsers", users.size() - activeUsers));
        return result;
    }

    @GetMapping("/users/{userId}/activity")
    public Map<String, Object> userActivity(@PathVariable String userId,
                                            HttpServletRequest request) {
        tokens.requireRole(request, Role.ADMIN);
        return activity.userActivity(userId);
    }

    @PostMapping("/users")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> provisionStaff(@Valid @RequestBody ProvisionStaffRequest body,
                                              HttpServletRequest request) {
        User admin = tokens.requireRole(request, Role.ADMIN);
        return userJson(accounts.provisionStaff(admin, body.fullName(), body.email(),
                body.password(), body.role()));
    }

    @PatchMapping({"/users/{userId}", "/users/{userId}/status"})
    public Map<String, Object> updateUser(@PathVariable String userId,
                                          @Valid @RequestBody UpdateUserRequest body,
                                          HttpServletRequest request) {
        User admin = tokens.requireRole(request, Role.ADMIN);
        return userJson(accounts.updateUser(admin, userId, body.role(), body.active()));
    }

    @PostMapping("/users/{userId}/reset-password")
    public Map<String, String> resetPassword(@PathVariable String userId,
                                             @Valid @RequestBody ResetPasswordRequest body,
                                             HttpServletRequest request) {
        User admin = tokens.requireRole(request, Role.ADMIN);
        accounts.resetPassword(admin, userId, body.newPassword());
        return Map.of("message", "Password reset successfully.");
    }

    @GetMapping("/audit-logs")
    public List<Map<String, Object>> auditLogs(HttpServletRequest request) {
        tokens.requireRole(request, Role.ADMIN);
        return accounts.listAuditLogs().stream().map(this::auditJson).toList();
    }

    private Map<String, Object> userJson(User user) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", user.getId());
        result.put("email", user.getEmail());
        result.put("fullName", user.getFullName());
        result.put("role", user.getRole());
        result.put("pseudonymId", user.getPseudonymToken());
        result.put("active", user.isActive());
        result.put("createdAt", user.getCreatedAt());
        return result;
    }

    private Map<String, Object> auditJson(AdminAuditLog audit) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", audit.getId());
        result.put("adminEmail", audit.getAdminEmail());
        result.put("action", audit.getAction());
        result.put("targetEmail", audit.getTargetEmail());
        result.put("targetRole", audit.getTargetRole());
        result.put("details", audit.getDetails());
        result.put("createdAt", audit.getCreatedAt());
        return result;
    }

    public record ProvisionStaffRequest(
            @NotBlank @Size(max = 120) String fullName,
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(min = 8) String password,
            @NotNull Role role) {
        public ProvisionStaffRequest {
            if (fullName != null) fullName = fullName.trim();
            if (email != null) email = email.trim();
        }
    }

    public record UpdateUserRequest(Role role, Boolean active) {}

    public record ResetPasswordRequest(@NotBlank @Size(min = 8) String newPassword) {}
}
