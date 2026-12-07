package edu.klu.wellbeing360.api;

import edu.klu.wellbeing360.domain.Registration;
import edu.klu.wellbeing360.domain.RegistrationStatus;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.domain.AttendanceRecord;
import edu.klu.wellbeing360.repository.ActivitySessionRepository;
import edu.klu.wellbeing360.repository.AttendanceRecordRepository;
import edu.klu.wellbeing360.repository.RegistrationRepository;
import edu.klu.wellbeing360.service.CheckInCodeService;
import edu.klu.wellbeing360.service.RegistrationService;
import edu.klu.wellbeing360.service.SessionTokenService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/registrations")
public class RegistrationController {
    private final SessionTokenService tokens;
    private final RegistrationService registrations;
    private final RegistrationRepository registrationRepository;
    private final ActivitySessionRepository sessions;
    private final AttendanceRecordRepository attendance;
    private final CheckInCodeService checkInCodes;

    public RegistrationController(SessionTokenService tokens, RegistrationService registrations,
                                  RegistrationRepository registrationRepository,
                                  ActivitySessionRepository sessions,
                                  AttendanceRecordRepository attendance,
                                  CheckInCodeService checkInCodes) {
        this.tokens = tokens;
        this.registrations = registrations;
        this.registrationRepository = registrationRepository;
        this.sessions = sessions;
        this.attendance = attendance;
        this.checkInCodes = checkInCodes;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<Map<String, Object>> list(HttpServletRequest request) {
        User user = tokens.requireRole(request, Role.STUDENT);
        long checkedAt = System.currentTimeMillis();
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
        List<Map<String, Object>> result = new ArrayList<>();

        for (Registration registration :
                registrationRepository.findAllByUserIdOrderByRegisteredAtDesc(user.getId())) {
            var session = sessions.findById(registration.getActivitySessionId())
                    .orElseThrow(() -> new IllegalStateException(
                            "A registration references a missing activity session."));

            AttendanceRecord checkIn = attendance
                    .findByUserIdAndActivitySessionId(user.getId(), session.getId()).orElse(null);
            String status = checkIn != null && checkIn.getStatus().name().equals("PRESENT")
                    ? "ATTENDED" : registration.getStatus().name();

            Map<String, Object> activity = new LinkedHashMap<>();
            activity.put("id", session.getId());
            activity.put("title", session.getTitle());
            activity.put("category", session.getCategory());
            activity.put("startsAt", session.getStartsAt().toInstant(ZoneOffset.UTC));
            activity.put("durationMinutes", session.getDurationMinutes());
            activity.put("location", session.getLocation());

            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", registration.getId());
            item.put("status", status);
            item.put("waitlistPosition", registration.getWaitlistPosition());
            item.put("checkedInAt", checkIn != null && checkIn.getStatus().name().equals("PRESENT")
                    ? checkIn.getMarkedAt().toInstant(ZoneOffset.UTC) : null);
            item.put("activitySession", activity);
            Map<String, Object> pass = null;
            if (registration.getStatus() == RegistrationStatus.REGISTERED
                    && session.getStartsAt().isAfter(now)
                    && user.getPseudonymToken() != null) {
                pass = Map.of(
                        "pseudonymToken", user.getPseudonymToken(),
                        "pin", checkInCodes.code(session.getId(), user.getPseudonymToken(), checkedAt),
                        "expiresAt", checkInCodes.expiresAt(checkedAt));
            }
            item.put("checkInPass", pass);
            result.add(item);
        }
        return result;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> register(@Valid @RequestBody RegistrationRequest body, HttpServletRequest request) {
        User user = tokens.requireRole(request, Role.STUDENT);
        return registrationJson(registrations.register(user, body.sessionId().trim()));
    }

    @DeleteMapping
    public Map<String, Boolean> cancel(@Valid @RequestBody RegistrationRequest body, HttpServletRequest request) {
        User user = tokens.requireRole(request, Role.STUDENT);
        registrations.cancel(user, body.sessionId().trim());
        return Map.of("ok", true);
    }

    @DeleteMapping("/{id}")
    public Map<String, Boolean> cancelById(@PathVariable String id, HttpServletRequest request) {
        User user = tokens.requireRole(request, Role.STUDENT);
        registrations.cancelByRegistrationId(user, id.trim());
        return Map.of("ok", true);
    }

    @PatchMapping("/{id}")
    public Map<String, Boolean> updateStatus(@PathVariable String id,
                                             @Valid @RequestBody StatusUpdateRequest body,
                                             HttpServletRequest request) {
        User user = tokens.requireRole(request, Role.STUDENT);
        registrations.cancelByRegistrationId(user, id.trim());
        return Map.of("ok", true);
    }

    private Map<String, Object> registrationJson(Registration registration) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", registration.getId());
        result.put("status", registration.getStatus());
        result.put("waitlistPosition", registration.getWaitlistPosition());
        return result;
    }

    public record RegistrationRequest(@NotBlank @Size(max = 128) String sessionId) {
        public RegistrationRequest {
            if (sessionId != null) sessionId = sessionId.trim();
        }
    }

    public record StatusUpdateRequest(@NotBlank @Pattern(regexp = "CANCELLED") String status) {}
}
