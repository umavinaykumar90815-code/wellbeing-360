package edu.klu.wellbeing360.repository;

import edu.klu.wellbeing360.domain.AdminAuditLog;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AdminAuditLogRepository extends JpaRepository<AdminAuditLog, String> {
    List<AdminAuditLog> findTop50ByOrderByCreatedAtDesc();
    List<AdminAuditLog> findAllByTargetEmailOrAdminEmailOrderByCreatedAtDesc(
            String targetEmail, String adminEmail);
}
