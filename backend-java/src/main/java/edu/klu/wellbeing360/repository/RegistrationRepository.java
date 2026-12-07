package edu.klu.wellbeing360.repository;

import edu.klu.wellbeing360.domain.Registration;
import edu.klu.wellbeing360.domain.RegistrationStatus;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RegistrationRepository extends JpaRepository<Registration, String> {
    Optional<Registration> findByUserIdAndActivitySessionId(String userId, String sessionId);
    List<Registration> findAllByUserIdOrderByRegisteredAtDesc(String userId);
    List<Registration> findAllByActivitySessionId(String sessionId);
    List<Registration> findAllByActivitySessionIdAndStatusOrderByRegisteredAtAsc(
            String sessionId, RegistrationStatus status);
    long countByActivitySessionIdAndStatus(String sessionId, RegistrationStatus status);

    @Query("select r from Registration r where r.activitySessionId = :sessionId "
            + "and r.status = :status order by r.waitlistPosition asc")
    List<Registration> findWaitlisted(@Param("sessionId") String sessionId,
                                     @Param("status") RegistrationStatus status);

    @Modifying
    @Query(value = "update \"Registration\" set \"waitlistPosition\" = :temporary "
            + "where \"id\" = :id", nativeQuery = true)
    void setTemporaryPosition(@Param("id") String id, @Param("temporary") int temporary);
}
