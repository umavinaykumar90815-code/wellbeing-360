package edu.klu.wellbeing360.api;

import edu.klu.wellbeing360.domain.Registration;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.service.RegistrationService;
import edu.klu.wellbeing360.service.SessionTokenService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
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

    public RegistrationController(SessionTokenService tokens, RegistrationService registrations) {
        this.tokens = tokens;
        this.registrations = registrations;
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
}
