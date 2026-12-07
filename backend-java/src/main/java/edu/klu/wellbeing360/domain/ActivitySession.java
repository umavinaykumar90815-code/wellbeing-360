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
@Table(name = "\"ActivitySession\"")
public class ActivitySession {
    @Id
    @Column(columnDefinition = "text")
    private String id;
    @Column(columnDefinition = "text", nullable = false, unique = true)
    private String slug;
    @Column(columnDefinition = "text", nullable = false)
    private String title;
    @Column(columnDefinition = "text", nullable = false)
    private String description;
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(columnDefinition = "\"ActivityCategory\"", nullable = false)
    private ActivityCategory category;
    @Column(name = "\"startsAt\"", nullable = false)
    private LocalDateTime startsAt;
    @Column(name = "\"durationMinutes\"", nullable = false)
    private int durationMinutes;
    @Column(nullable = false)
    private int capacity;
    @Column(columnDefinition = "text", nullable = false)
    private String location;
    @Column(name = "\"createdById\"", columnDefinition = "text", nullable = false)
    private String createdById;
    @Column(name = "\"createdAt\"", nullable = false)
    private LocalDateTime createdAt;
    @Column(name = "\"updatedAt\"", nullable = false)
    private LocalDateTime updatedAt;

    protected ActivitySession() {}

    public ActivitySession(String id, String slug, String title, String description, ActivityCategory category,
                           LocalDateTime startsAt, int durationMinutes, int capacity, String location,
                           String createdById, LocalDateTime now) {
        this.id = id;
        this.slug = slug;
        this.title = title;
        this.description = description;
        this.category = category;
        this.startsAt = startsAt;
        this.durationMinutes = durationMinutes;
        this.capacity = capacity;
        this.location = location;
        this.createdById = createdById;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public String getId() { return id; }
    public String getSlug() { return slug; }
    public String getTitle() { return title; }
    public String getDescription() { return description; }
    public ActivityCategory getCategory() { return category; }
    public LocalDateTime getStartsAt() { return startsAt; }
    public int getDurationMinutes() { return durationMinutes; }
    public int getCapacity() { return capacity; }
    public String getLocation() { return location; }
    public String getCreatedById() { return createdById; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
}
