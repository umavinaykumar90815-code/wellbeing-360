package edu.klu.wellbeing360.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "\"AttendanceRecord\"")
public class AttendanceRecord {
    @Id
    @Column(columnDefinition = "text")
    private String id;
    @Column(name = "\"userId\"", columnDefinition = "text", nullable = false)
    private String userId;
    @Column(name = "\"activitySessionId\"", columnDefinition = "text", nullable = false)
    private String activitySessionId;
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(columnDefinition = "\"AttendanceStatus\"", nullable = false)
    private AttendanceStatus status;
    @Column(name = "\"markedById\"", columnDefinition = "text")
    private String markedById;
    @Column(name = "\"markedAt\"", nullable = false)
    private LocalDateTime markedAt;

    protected AttendanceRecord() {}

    public AttendanceRecord(String id, String userId, String sessionId, AttendanceStatus status,
                            String markedById, LocalDateTime markedAt) {
        this.id = id;
        this.userId = userId;
        this.activitySessionId = sessionId;
        this.status = status;
        this.markedById = markedById;
        this.markedAt = markedAt;
    }

    public String getId() { return id; }
    public String getUserId() { return userId; }
    public String getActivitySessionId() { return activitySessionId; }
    public AttendanceStatus getStatus() { return status; }
    public String getMarkedById() { return markedById; }
    public LocalDateTime getMarkedAt() { return markedAt; }

    public void mark(AttendanceStatus status, String marker, LocalDateTime at) {
        this.status = status;
        this.markedById = marker;
        this.markedAt = at;
    }
}
