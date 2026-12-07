package edu.klu.wellbeing360.api;

import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.UserRepository;
import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.security.JwtAuthFilter;
import edu.klu.wellbeing360.service.IdGenerator;
import edu.klu.wellbeing360.service.SessionTokenService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final UserRepository users;
    private final SessionTokenService tokens;
    private final IdGenerator ids;
    private final BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder();

    public AuthController(UserRepository users, SessionTokenService tokens, IdGenerator ids) {
        this.users = users;
        this.tokens = tokens;
        this.ids = ids;
    }

    @PostMapping("/login")
    public Map<String, Object> login(@Valid @RequestBody LoginRequest body, HttpServletResponse response) {
        if (body.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password must not exceed 72 UTF-8 bytes.");
        }
        String email = body.email().trim().toLowerCase(Locale.ROOT);
        Optional<User> found;
        try {
            found = users.findByEmail(email);
        } catch (RuntimeException exception) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Database connection failed. Please retry in a moment.");
        }
        User user = found.orElse(null);
        if (user == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password.");
        }
        if (!user.isActive()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    JwtAuthFilter.ACCOUNT_SUSPENDED_MESSAGE);
        }
        if (!bcrypt.matches(body.password(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password.");
        }
        String token = tokens.issue(user.getId(), response);
        Map<String, Object> result = userResponse(user);
        result.put("token", token);
        return result;
    }

    @PostMapping("/register")
    public ResponseEntity<Map<String, Object>> register(
            @Valid @RequestBody RegistrationRequest body,
            HttpServletResponse response
    ) {
        if (body.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password must not exceed 72 UTF-8 bytes.");
        }

        String email = body.email().trim().toLowerCase(Locale.ROOT);
        if (users.existsByEmail(email)) {
            return registrationConflict();
        }

        LocalDateTime now = LocalDateTime.now();
        User user = new User(
                ids.cuid(),
                email,
                body.fullName().trim(),
                bcrypt.encode(body.password()),
                Role.STUDENT,
                now,
                now
        );

        try {
            users.saveAndFlush(user);
        } catch (DataIntegrityViolationException exception) {
            if (users.existsByEmail(email)) {
                return registrationConflict();
            }
            throw exception;
        }

        String token = tokens.issue(user.getId(), response);
        Map<String, Object> result = userResponse(user);
        result.put("token", token);
        return ResponseEntity.ok(result);
    }

    @PostMapping("/logout")
    public Map<String, Boolean> logout(HttpServletResponse response) {
        tokens.clear(response);
        return Map.of("ok", true);
    }

    @GetMapping("/me")
    public Map<String, Object> me(HttpServletRequest request) {
        return userResponse(tokens.requireUser(request));
    }

    private Map<String, Object> userResponse(User user) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", user.getId());
        result.put("email", user.getEmail());
        result.put("role", user.getRole());
        result.put("pseudonymToken", user.getPseudonymToken());
        return result;
    }

    private ResponseEntity<Map<String, Object>> registrationConflict() {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(Map.of("message", "An account with this email already exists."));
    }

    public record RegistrationRequest(
            @NotBlank @Size(max = 254) @Email String email,
            @NotBlank @Size(min = 8) String password,
            @NotBlank String fullName) {
        public RegistrationRequest {
            if (email != null) email = email.trim();
            if (fullName != null) fullName = fullName.trim();
        }
    }

    public record LoginRequest(
            @NotBlank @Email @Size(max = 254) String email,
            @jakarta.validation.constraints.NotNull @Size(min = 1) String password) {
        public LoginRequest {
            if (email != null) email = email.trim();
        }
    }
}
