package edu.klu.wellbeing360.api;

import edu.klu.wellbeing360.service.PasswordResetService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class PasswordResetController {
    private final PasswordResetService passwordResets;

    public PasswordResetController(PasswordResetService passwordResets) {
        this.passwordResets = passwordResets;
    }

    @PostMapping("/forgot-password")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public ResponseEntity<PasswordResetService.ResetRequestResult> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest body) {
        return ResponseEntity.accepted()
                .header("Cache-Control", "no-store")
                .body(passwordResets.requestReset(body.email()));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Map<String, String>> resetPassword(
            @Valid @RequestBody ResetPasswordRequest body) {
        if (body.newPassword().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new org.springframework.web.server.ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Password must not exceed 72 UTF-8 bytes.");
        }
        passwordResets.resetPassword(body.email(), body.resetToken(), body.newPassword());
        return ResponseEntity.ok()
                .header("Cache-Control", "no-store")
                .body(Map.of("message", "Password updated successfully. You can now sign in."));
    }

    public record ForgotPasswordRequest(@NotBlank @Email @Size(max = 254) String email) {
        public ForgotPasswordRequest {
            if (email != null) email = email.trim();
        }
    }

    public record ResetPasswordRequest(
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank @Size(max = 128) String resetToken,
            @NotBlank @Size(min = 8) String newPassword) {}
}
