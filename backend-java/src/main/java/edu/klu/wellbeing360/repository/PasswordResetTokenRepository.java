package edu.klu.wellbeing360.repository;

import edu.klu.wellbeing360.domain.PasswordResetToken;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PasswordResetTokenRepository extends JpaRepository<PasswordResetToken, String> {
    Optional<PasswordResetToken> findByTokenHash(String tokenHash);
    List<PasswordResetToken> findAllByUserIdAndUsedAtIsNull(String userId);

    @Modifying
    @Query("""
            update PasswordResetToken token
            set token.usedAt = :now
            where token.id = :id and token.usedAt is null and token.expiresAt > :now
            """)
    int consumeIfUnusedAndUnexpired(@Param("id") String id, @Param("now") LocalDateTime now);
}
