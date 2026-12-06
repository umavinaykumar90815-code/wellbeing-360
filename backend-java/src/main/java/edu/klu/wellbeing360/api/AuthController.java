package edu.klu.wellbeing360.api;

import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.UserRepository;
import edu.klu.wellbeing360.service.SessionTokenService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpStatus;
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
    private final BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder();

    public AuthController(UserRepository users, SessionTokenService tokens) {
        this.users = users;
        this.tokens = tokens;
    }

    @PostMapping("/login")
    public Map<String, Object> login(@Valid @RequestBody LoginRequest body, HttpServletResponse response) {
        if (body.password().getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password must not exceed 72 UTF-8 bytes.");
        }
        String email = body.email().trim().toLowerCase(java.util.Locale.ROOT);
        Optional<User> found;
        try {
            found = users.findByEmail(email);
        } catch (RuntimeException exception) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Database connection failed. Please retry in a moment.");
        }
        User user = found.orElse(null);
        if (user == null || !bcrypt.matches(body.password(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password.");
        }
        String token = tokens.issue(user.getId(), response);
        Map<String, Object> result = userResponse(user);
        result.put("token", token);
        return result;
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

    public record LoginRequest(
            @NotBlank @Email @Size(max = 254) String email,
            @jakarta.validation.constraints.NotNull @Size(min = 1) String password) {
        public LoginRequest {
            if (email != null) email = email.trim();
        }
    }
}
