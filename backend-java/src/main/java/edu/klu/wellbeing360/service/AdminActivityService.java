package edu.klu.wellbeing360.service;

import edu.klu.wellbeing360.domain.ActivitySession;
import edu.klu.wellbeing360.domain.AdminAuditLog;
import edu.klu.wellbeing360.domain.AttendanceRecord;
import edu.klu.wellbeing360.domain.Registration;
import edu.klu.wellbeing360.domain.TrainingCompletion;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.ActivitySessionRepository;
import edu.klu.wellbeing360.repository.AdminAuditLogRepository;
import edu.klu.wellbeing360.repository.AttendanceRecordRepository;
import edu.klu.wellbeing360.repository.RegistrationRepository;
import edu.klu.wellbeing360.repository.TrainingCompletionRepository;
import edu.klu.wellbeing360.repository.UserRepository;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AdminActivityService {
    private final UserRepository users;
    private final RegistrationRepository registrations;
    private final AttendanceRecordRepository attendance;
    private final TrainingCompletionRepository trainingCompletions;
    private final ActivitySessionRepository sessions;
    private final AdminAuditLogRepository auditLogs;

    public AdminActivityService(UserRepository users, RegistrationRepository registrations,
                                AttendanceRecordRepository attendance,
                                TrainingCompletionRepository trainingCompletions,
                                ActivitySessionRepository sessions,
                                AdminAuditLogRepository auditLogs) {
        this.users = users;
        this.registrations = registrations;
        this.attendance = attendance;
        this.trainingCompletions = trainingCompletions;
        this.sessions = sessions;
        this.auditLogs = auditLogs;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> userActivity(String userId) {
        User user = users.findById(userId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found."));
        List<Registration> userRegistrations =
                registrations.findAllByUserIdOrderByRegisteredAtDesc(userId);
        List<AttendanceRecord> checkIns =
                attendance.findAllByUserIdOrderByMarkedAtDesc(userId);
        List<AttendanceRecord> checkInsMarked =
                attendance.findAllByMarkedByIdOrderByMarkedAtDesc(userId);
        List<TrainingCompletion> completions =
                trainingCompletions.findAllByUserIdOrderByCompletedAtDesc(userId);
        List<ActivitySession> createdSessions =
                sessions.findAllByCreatedByIdOrderByStartsAtDesc(userId);
        List<AdminAuditLog> userAuditLogs =
                auditLogs.findAllByTargetEmailOrAdminEmailOrderByCreatedAtDesc(
                        user.getEmail(), user.getEmail());

        Set<String> sessionIds = new HashSet<>();
        userRegistrations.forEach(record -> sessionIds.add(record.getActivitySessionId()));
        checkIns.forEach(record -> sessionIds.add(record.getActivitySessionId()));
        checkInsMarked.forEach(record -> sessionIds.add(record.getActivitySessionId()));
        Map<String, ActivitySession> sessionsById = new HashMap<>();
        sessions.findAllById(sessionIds).forEach(session -> sessionsById.put(session.getId(), session));

        Set<String> relatedUserIds = new HashSet<>();
        relatedUserIds.add(userId);
        checkIns.forEach(record -> {
            if (record.getMarkedById() != null) relatedUserIds.add(record.getMarkedById());
        });
        checkInsMarked.forEach(record -> relatedUserIds.add(record.getUserId()));
        Map<String, User> usersById = new HashMap<>();
        users.findAllById(relatedUserIds).forEach(related -> usersById.put(related.getId(), related));

        List<Map<String, Object>> registrationJson = userRegistrations.stream()
                .map(record -> registrationJson(record, sessionsById.get(record.getActivitySessionId())))
                .toList();
        List<Map<String, Object>> checkInJson = checkIns.stream()
                .map(record -> attendanceJson(record, sessionsById.get(record.getActivitySessionId()),
                        usersById.get(record.getUserId()), usersById.get(record.getMarkedById())))
                .toList();
        List<Map<String, Object>> checkInsMarkedJson = checkInsMarked.stream()
                .map(record -> attendanceJson(record, sessionsById.get(record.getActivitySessionId()),
                        usersById.get(record.getUserId()), usersById.get(record.getMarkedById())))
                .toList();
        List<Map<String, Object>> completionJson = completions.stream()
                .map(this::trainingJson)
                .toList();
        List<Map<String, Object>> createdSessionJson = createdSessions.stream()
                .map(this::sessionJson)
                .toList();
        List<Map<String, Object>> auditJson = userAuditLogs.stream()
                .map(log -> auditJson(log, user.getEmail()))
                .toList();

        Map<String, Object> activity = new LinkedHashMap<>();
        activity.put("registrations", registrationJson);
        activity.put("checkIns", checkInJson);
        activity.put("checkInsMarked", checkInsMarkedJson);
        activity.put("trainingCompletions", completionJson);
        activity.put("sessionsCreated", createdSessionJson);
        activity.put("auditLogs", auditJson);

        long presentCount = checkIns.stream()
                .filter(record -> "PRESENT".equals(record.getStatus().name()))
                .count();
        long absentCount = checkIns.size() - presentCount;
        long performedCount = userAuditLogs.stream()
                .filter(log -> log.getAdminEmail().equals(user.getEmail()))
                .count();
        long targetedCount = userAuditLogs.stream()
                .filter(log -> log.getTargetEmail().equals(user.getEmail()))
                .count();

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("registrationCount", registrationJson.size());
        summary.put("checkInCount", checkInJson.size());
        summary.put("checkInsMarkedCount", checkInsMarkedJson.size());
        summary.put("checkInsPresentCount", presentCount);
        summary.put("checkInsAbsentCount", absentCount);
        summary.put("trainingCompletionCount", completionJson.size());
        summary.put("sessionsCreatedCount", createdSessionJson.size());
        summary.put("auditLogCount", auditJson.size());
        summary.put("auditLogsPerformedCount", performedCount);
        summary.put("auditLogsTargetedCount", targetedCount);

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("user", userJson(user));
        response.put("activity", activity);
        response.put("summary", summary);
        return response;
    }

    private Map<String, Object> userJson(User user) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", user.getId());
        result.put("fullName", user.getFullName());
        result.put("email", user.getEmail());
        result.put("role", user.getRole());
        result.put("pseudonymId", user.getPseudonymToken());
        result.put("active", user.isActive());
        result.put("createdAt", user.getCreatedAt());
        result.put("updatedAt", user.getUpdatedAt());
        return result;
    }

    private Map<String, Object> registrationJson(Registration record, ActivitySession session) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", record.getId());
        result.put("status", record.getStatus());
        result.put("waitlistPosition", record.getWaitlistPosition());
        result.put("registeredAt", record.getRegisteredAt());
        result.put("updatedAt", record.getUpdatedAt());
        result.put("activitySession", sessionJson(session));
        return result;
    }

    private Map<String, Object> attendanceJson(AttendanceRecord record, ActivitySession session,
                                               User attendee, User marker) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", record.getId());
        result.put("status", record.getStatus());
        result.put("markedAt", record.getMarkedAt());
        result.put("markedById", record.getMarkedById());
        result.put("user", relatedUserJson(attendee));
        result.put("markedBy", relatedUserJson(marker));
        result.put("activitySession", sessionJson(session));
        return result;
    }

    private Map<String, Object> relatedUserJson(User user) {
        if (user == null) return null;
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", user.getId());
        result.put("fullName", user.getFullName());
        result.put("email", user.getEmail());
        return result;
    }

    private Map<String, Object> trainingJson(TrainingCompletion completion) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", completion.getId());
        result.put("tier", completion.getTier());
        result.put("completedAt", completion.getCompletedAt());
        result.put("durationMinutes", completion.getDurationMinutes());
        return result;
    }

    private Map<String, Object> sessionJson(ActivitySession session) {
        if (session == null) return null;
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", session.getId());
        result.put("slug", session.getSlug());
        result.put("title", session.getTitle());
        result.put("description", session.getDescription());
        result.put("category", session.getCategory());
        result.put("startsAt", session.getStartsAt());
        result.put("durationMinutes", session.getDurationMinutes());
        result.put("capacity", session.getCapacity());
        result.put("location", session.getLocation());
        result.put("createdById", session.getCreatedById());
        result.put("createdAt", session.getCreatedAt());
        result.put("updatedAt", session.getUpdatedAt());
        return result;
    }

    private Map<String, Object> auditJson(AdminAuditLog log, String email) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", log.getId());
        result.put("adminEmail", log.getAdminEmail());
        result.put("action", log.getAction());
        result.put("targetEmail", log.getTargetEmail());
        result.put("targetRole", log.getTargetRole());
        result.put("details", log.getDetails());
        result.put("createdAt", log.getCreatedAt());
        result.put("performedByUser", log.getAdminEmail().equals(email));
        result.put("targetedUser", log.getTargetEmail().equals(email));
        return result;
    }
}
