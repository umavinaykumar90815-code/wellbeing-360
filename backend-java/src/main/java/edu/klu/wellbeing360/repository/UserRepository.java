package edu.klu.wellbeing360.repository;

import edu.klu.wellbeing360.domain.User;
import edu.klu.wellbeing360.domain.Role;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<User, String> {
    Optional<User> findByEmail(String email);
    boolean existsByEmail(String email);
    Optional<User> findFirstByRole(Role role);
    List<User> findAllByOrderByCreatedAtDesc();
}
