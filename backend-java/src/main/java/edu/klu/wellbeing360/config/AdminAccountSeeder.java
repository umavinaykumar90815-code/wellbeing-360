package edu.klu.wellbeing360.config;

import edu.klu.wellbeing360.domain.Role;
import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.repository.UserRepository;
import edu.klu.wellbeing360.service.IdGenerator;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class AdminAccountSeeder implements CommandLineRunner {
    private final UserRepository users;
    private final IdGenerator ids;
    private final BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder();
    private final String email;
    private final String password;

    public AdminAccountSeeder(
            UserRepository users,
            IdGenerator ids,
            @Value("${wellbeing.admin-email:admin@wellbeing360.local}") String email,
            @Value("${wellbeing.admin-password:}") String password
    ) {
        this.users = users;
        this.ids = ids;
        this.email = email.trim().toLowerCase(Locale.ROOT);
        this.password = password;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (password == null || password.length() < 12
                || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new IllegalStateException(
                    "ADMIN_PASSWORD must be configured with 12-72 UTF-8 bytes.");
        }
        if (users.findFirstByRole(Role.ADMIN).isPresent()) {
            return;
        }

        LocalDateTime now = LocalDateTime.now();
        User admin = users.findByEmail(email).orElseGet(() ->
                new User(ids.cuid(), email, "Administrator", bcrypt.encode(password), Role.ADMIN, now, now));
        admin.setRole(Role.ADMIN);
        admin.setActive(true);
        admin.setPasswordHash(bcrypt.encode(password));
        admin.setUpdatedAt(now);
        users.save(admin);
    }
}
