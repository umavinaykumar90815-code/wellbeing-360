package edu.klu.wellbeing360.repository;

import edu.klu.wellbeing360.domain.ActivityCategory;
import edu.klu.wellbeing360.domain.ActivitySession;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ActivitySessionRepository extends JpaRepository<ActivitySession, String> {
    List<ActivitySession> findAllByCreatedByIdOrderByStartsAtDesc(String createdById);
    List<ActivitySession> findAllByOrderByStartsAtAsc();
    List<ActivitySession> findAllByCategoryOrderByStartsAtAsc(ActivityCategory category);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from ActivitySession s where s.id = :id")
    Optional<ActivitySession> findByIdForUpdate(@Param("id") String id);
}
