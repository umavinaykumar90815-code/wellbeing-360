package edu.klu.wellbeing360.repository;

import edu.klu.wellbeing360.domain.AttendanceRecord;
import edu.klu.wellbeing360.domain.AttendanceStatus;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AttendanceRecordRepository extends JpaRepository<AttendanceRecord, String> {
    List<AttendanceRecord> findAllByUserIdOrderByMarkedAtDesc(String userId);
    List<AttendanceRecord> findAllByMarkedByIdOrderByMarkedAtDesc(String markedById);
    List<AttendanceRecord> findAllByActivitySessionId(String sessionId);
    Optional<AttendanceRecord> findByUserIdAndActivitySessionId(String userId, String sessionId);
    Optional<AttendanceRecord> findByUserIdAndActivitySessionIdAndStatus(
            String userId, String sessionId, AttendanceStatus status);
}
