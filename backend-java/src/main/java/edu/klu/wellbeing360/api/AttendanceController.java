package edu.klu.wellbeing360.api;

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
import edu.klu.wellbeing360.service.IdGenerator;
import edu.klu.wellbeing360.service.SessionTokenService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/attendance")
public class AttendanceController {
    private final ActivitySessionRepository sessions;
    private final RegistrationRepository registrations;
    private final AttendanceRecordRepository attendance;
    private final UserRepository users;
    private final SessionTokenService tokens;
    private final IdGenerator ids;

    public AttendanceController(ActivitySessionRepository sessions, RegistrationRepository registrations,
                                AttendanceRecordRepository attendance, UserRepository users,
                                SessionTokenService tokens, IdGenerator ids) {
        this.sessions = sessions;
        this.registrations = registrations;
        this.attendance = attendance;
        this.users = users;
        this.tokens = tokens;
        this.ids = ids;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public Map<String, Object> get(@RequestParam(required = false) String sessionId,
                                   HttpServletRequest request) {
        tokens.requireRole(request, Role.OPERATOR, Role.ADMIN);
        if (sessionId == null || sessionId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "sessionId is required.");
        }
        ActivitySession session = sessions.findById(sessionId.trim())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Activity session not found."));
        List<Registration> confirmed = registrations
                .findAllByActivitySessionIdAndStatusOrderByRegisteredAtAsc(session.getId(), RegistrationStatus.REGISTERED);
        Map<String, User> usersById = new HashMap<>();
        users.findAllById(confirmed.stream().map(Registration::getUserId).toList())
                .forEach(user -> usersById.put(user.getId(), user));
        Set<String> attendedUserIds = new HashSet<>();
        attendance.findAllByActivitySessionId(session.getId()).stream()
                .filter(record -> record.getStatus() == AttendanceStatus.PRESENT)
                .forEach(record -> attendedUserIds.add(record.getUserId()));
        List<Map<String, Object>> roster = new ArrayList<>();
        for (Registration registration : confirmed) {
            User student = usersById.get(registration.getUserId());
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("registrationId", registration.getId());
            row.put("pseudonymToken", student == null ? null : student.getPseudonymToken());
            row.put("attended", attendedUserIds.contains(registration.getUserId()));
            roster.add(row);
        }
        Map<String, Object> response = new LinkedHashMap<>();
        Map<String, Object> sessionJson = new LinkedHashMap<>();
        sessionJson.put("id", session.getId());
        sessionJson.put("title", session.getTitle());
        sessionJson.put("category", session.getCategory());
        sessionJson.put("startsAt", session.getStartsAt().toInstant(ZoneOffset.UTC));
        sessionJson.put("durationMinutes", session.getDurationMinutes());
        sessionJson.put("capacity", session.getCapacity());
        sessionJson.put("location", session.getLocation());
        response.put("session", sessionJson);
        response.put("roster", roster);
        return response;
    }

    @PostMapping
    @Transactional
    public Map<String, Object> save(@Valid @RequestBody AttendanceRequest body, HttpServletRequest request) {
        User operator = tokens.requireRole(request, Role.OPERATOR, Role.ADMIN);
        String sessionId = body.sessionId().trim();
        if (body.records().stream().map(AttendanceInput::registrationId).distinct().count() != body.records().size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Registration IDs must be unique.");
        }
        sessions.findByIdForUpdate(sessionId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Activity session not found."));
        Map<String, Registration> confirmedById = new HashMap<>();
        registrations.findAllByActivitySessionIdAndStatusOrderByRegisteredAtAsc(
                sessionId, RegistrationStatus.REGISTERED).forEach(reg -> confirmedById.put(reg.getId(), reg));
        if (body.records().stream().anyMatch(row -> !confirmedById.containsKey(row.registrationId()))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Every registration must be confirmed and belong to this session.");
        }
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
        for (AttendanceInput input : body.records()) {
            Registration registration = confirmedById.get(input.registrationId());
            AttendanceStatus status = input.attended() ? AttendanceStatus.PRESENT : AttendanceStatus.ABSENT;
            AttendanceRecord record = attendance.findByUserIdAndActivitySessionId(registration.getUserId(), sessionId)
                    .orElseGet(() -> new AttendanceRecord(ids.cuid(), registration.getUserId(),
                            sessionId, status, operator.getId(), now));
            record.mark(status, operator.getId(), now);
            attendance.save(record);
        }
        attendance.flush();
        return Map.of("ok", true, "savedCount", body.records().size());
    }

    public record AttendanceRequest(@NotBlank @Size(max = 128) String sessionId,
                                    @NotEmpty @Size(max = 500) List<@Valid AttendanceInput> records) {
        public AttendanceRequest {
            if (sessionId != null) sessionId = sessionId.trim();
        }
    }

    public record AttendanceInput(@NotBlank @Size(max = 128) String registrationId,
                                  @NotNull Boolean attended) {
        public AttendanceInput {
            if (registrationId != null) registrationId = registrationId.trim();
        }
    }
}
