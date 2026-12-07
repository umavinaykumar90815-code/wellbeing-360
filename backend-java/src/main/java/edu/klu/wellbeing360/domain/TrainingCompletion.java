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
@Table(name = "\"TrainingCompletion\"")
public class TrainingCompletion {
    @Id
    @Column(columnDefinition = "text")
    private String id;

    @Column(name = "\"userId\"", columnDefinition = "text", nullable = false)
    private String userId;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(columnDefinition = "\"TrainingTier\"", nullable = false)
    private TrainingTier tier;

    @Column(name = "\"completedAt\"", nullable = false)
    private LocalDateTime completedAt;

    @Column(name = "\"durationMinutes\"", nullable = false)
    private int durationMinutes;

    protected TrainingCompletion() {}

    public String getId() { return id; }
    public String getUserId() { return userId; }
    public TrainingTier getTier() { return tier; }
    public LocalDateTime getCompletedAt() { return completedAt; }
    public int getDurationMinutes() { return durationMinutes; }
}
