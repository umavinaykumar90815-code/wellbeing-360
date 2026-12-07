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
@Table(name = "\"Registration\"")
public class Registration {
    @Id
    @Column(columnDefinition = "text")
    private String id;
    @Column(name = "\"userId\"", columnDefinition = "text", nullable = false)
    private String userId;
    @Column(name = "\"activitySessionId\"", columnDefinition = "text", nullable = false)
    private String activitySessionId;
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(columnDefinition = "\"RegistrationStatus\"", nullable = false)
    private RegistrationStatus status;
    @Column(name = "\"waitlistPosition\"")
    private Integer waitlistPosition;
    @Column(name = "\"registeredAt\"", nullable = false)
    private LocalDateTime registeredAt;
    @Column(name = "\"updatedAt\"", nullable = false)
    private LocalDateTime updatedAt;

    protected Registration() {}

    public Registration(String id, String userId, String sessionId, RegistrationStatus status,
                        Integer waitlistPosition, LocalDateTime now) {
        this.id = id;
        this.userId = userId;
        this.activitySessionId = sessionId;
        this.status = status;
        this.waitlistPosition = waitlistPosition;
        this.registeredAt = now;
        this.updatedAt = now;
    }

    public String getId() { return id; }
    public String getUserId() { return userId; }
    public String getActivitySessionId() { return activitySessionId; }
    public RegistrationStatus getStatus() { return status; }
    public Integer getWaitlistPosition() { return waitlistPosition; }
    public LocalDateTime getRegisteredAt() { return registeredAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setStatus(RegistrationStatus status) { this.status = status; }
    public void setWaitlistPosition(Integer waitlistPosition) { this.waitlistPosition = waitlistPosition; }
    public void setRegisteredAt(LocalDateTime registeredAt) { this.registeredAt = registeredAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
