package edu.klu.wellbeing360.api;

import edu.klu.wellbeing360.domain.ActivityCategory;
import edu.klu.wellbeing360.domain.ActivitySession;
import edu.klu.wellbeing360.domain.Registration;
import edu.klu.wellbeing360.domain.RegistrationStatus;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.ActivitySessionRepository;
import edu.klu.wellbeing360.repository.RegistrationRepository;
import edu.klu.wellbeing360.service.CheckInCodeService;
import edu.klu.wellbeing360.service.IdGenerator;
import edu.klu.wellbeing360.service.SessionTokenService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/sessions")
public class SessionController {
    private static final ZoneOffset CAMPUS_OFFSET = ZoneOffset.ofHoursMinutes(5, 30);
    private final ActivitySessionRepository sessions;
    private final RegistrationRepository registrations;
    private final SessionTokenService tokens;
    private final IdGenerator ids;
    private final CheckInCodeService checkInCodes;

    public SessionController(ActivitySessionRepository sessions, RegistrationRepository registrations,
                             SessionTokenService tokens, IdGenerator ids, CheckInCodeService checkInCodes) {
        this.sessions = sessions;
        this.registrations = registrations;
        this.tokens = tokens;
        this.ids = ids;
        this.checkInCodes = checkInCodes;
    }

    @GetMapping
    public List<Map<String, Object>> list(@RequestParam(required = false) String category,
                                          HttpServletRequest request) {
        User user = tokens.requireUser(request);
        ActivityCategory selected = null;
        if (category != null && !category.isBlank()) {
            try {
                selected = ActivityCategory.valueOf(category);
            } catch (IllegalArgumentException exception) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid activity category.");
            }
        }
        List<ActivitySession> found = selected == null
                ? sessions.findAllByOrderByStartsAtAsc()
                : sessions.findAllByCategoryOrderByStartsAtAsc(selected);
        List<Map<String, Object>> result = new ArrayList<>();
        for (ActivitySession session : found) {
            List<Registration> active = registrations.findAllByActivitySessionId(session.getId()).stream()
                    .filter(registration -> registration.getStatus() != RegistrationStatus.CANCELLED).toList();
            long registered = active.stream().filter(r -> r.getStatus() == RegistrationStatus.REGISTERED).count();
            long waiting = active.stream().filter(r -> r.getStatus() == RegistrationStatus.WAITLISTED).count();
            Map<String, Object> item = sessionJson(session);
            item.put("registeredCount", registered);
            item.put("confirmedCount", registered);
            item.put("waitlistCount", waiting);
            item.put("spotsRemaining", Math.max(session.getCapacity() - registered, 0));
            if (user.getRole() == Role.STUDENT) {
                Registration mine = active.stream().filter(r -> r.getUserId().equals(user.getId())).findFirst().orElse(null);
                Map<String, Object> registrationData = null;
                if (mine != null) {
                    registrationData = new LinkedHashMap<>();
                    registrationData.put("status", mine.getStatus());
                    registrationData.put("waitlistPosition", mine.getWaitlistPosition());
                }
                item.put("userRegistration", registrationData);
                Map<String, Object> pass = null;
                if (mine != null && mine.getStatus() == RegistrationStatus.REGISTERED
                        && session.getStartsAt().isAfter(LocalDateTime.now(ZoneOffset.UTC))
                        && user.getPseudonymToken() != null) {
                    long now = System.currentTimeMillis();
                    pass = Map.of("pseudonymToken", user.getPseudonymToken(),
                            "pin", checkInCodes.code(session.getId(), user.getPseudonymToken(), now),
                            "expiresAt", checkInCodes.expiresAt(now));
                }
                item.put("checkInPass", pass);
            }
            result.add(item);
        }
        return result;
    }

    @PostMapping
    @org.springframework.web.bind.annotation.ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> create(@Valid @RequestBody CreateSessionRequest body,
                                      HttpServletRequest request) {
        User operator = tokens.requireRole(request, Role.OPERATOR, Role.ADMIN);
        LocalDate date;
        LocalTime time;
        try {
            date = LocalDate.parse(body.sessionDate());
            time = LocalTime.parse(body.startTime());
        } catch (RuntimeException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid session date or time.");
        }
        LocalDateTime start = date.atTime(time).toInstant(CAMPUS_OFFSET).atOffset(ZoneOffset.UTC).toLocalDateTime();
        String slugBase = Normalizer.normalize(body.title().strip(), Normalizer.Form.NFKD)
                .replaceAll("\\p{M}+", "").toLowerCase(java.util.Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-").replaceAll("(^-+|-+$)", "");
        if (slugBase.isEmpty()) slugBase = "activity";
        ActivitySession session = new ActivitySession(ids.cuid(),
                slugBase + "-" + UUID.randomUUID().toString().substring(0, 8),
                body.title().trim(), body.description().trim(), body.category(), start,
                body.durationMins(), body.capacity(), body.venue().trim(), operator.getId(),
                LocalDateTime.now(ZoneOffset.UTC));
        ActivitySession saved = sessions.save(session);
        return sessionJson(saved);
    }

    private Map<String, Object> sessionJson(ActivitySession session) {
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", session.getId());
        item.put("title", session.getTitle());
        item.put("description", session.getDescription());
        item.put("category", session.getCategory());
        item.put("startsAt", session.getStartsAt().toInstant(ZoneOffset.UTC));
        item.put("durationMinutes", session.getDurationMinutes());
        item.put("capacity", session.getCapacity());
        item.put("location", session.getLocation());
        return item;
    }

    public record CreateSessionRequest(
            @NotBlank @Size(max = 120) String title,
            @NotNull ActivityCategory category,
            @NotBlank @Size(max = 2000) String description,
            @NotBlank @Size(max = 200) String venue,
            @Min(1) @Max(200) int capacity,
            @NotBlank @Pattern(regexp = "\\d{4}-\\d{2}-\\d{2}") String sessionDate,
            @NotBlank @Pattern(regexp = "(?:[01]\\d|2[0-3]):[0-5]\\d") String startTime,
            @Min(1) @Max(1440) int durationMins) {
        public CreateSessionRequest {
            if (title != null) title = title.trim();
            if (description != null) description = description.trim();
            if (venue != null) venue = venue.trim();
        }
    }
}
