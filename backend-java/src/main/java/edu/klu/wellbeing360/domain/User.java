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
@Table(name = "\"User\"")
public class User {
    @Id
    @Column(columnDefinition = "text")
    private String id;
    @Column(columnDefinition = "text", nullable = false, unique = true)
    private String email;
    @Column(name = "\"fullName\"", columnDefinition = "text", nullable = false)
    private String fullName;
    @Column(name = "\"passwordHash\"", columnDefinition = "text", nullable = false)
    private String passwordHash;
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(columnDefinition = "\"Role\"", nullable = false)
    private Role role;
    @Column(name = "\"pseudonymToken\"", columnDefinition = "text", unique = true)
    private String pseudonymToken;
    @Column(nullable = false)
    private boolean active = true;
    @Column(name = "\"createdAt\"", nullable = false)
    private LocalDateTime createdAt;
    @Column(name = "\"updatedAt\"", nullable = false)
    private LocalDateTime updatedAt;

    protected User() {}

    public User(String id, String email, String fullName, String passwordHash, Role role,
                LocalDateTime createdAt, LocalDateTime updatedAt) {
        this.id = id;
        this.email = email;
        this.fullName = fullName;
        this.passwordHash = passwordHash;
        this.role = role;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }

    public String getId() { return id; }
    public String getEmail() { return email; }
    public String getFullName() { return fullName; }
    public String getPasswordHash() { return passwordHash; }
    public Role getRole() { return role; }
    public String getPseudonymToken() { return pseudonymToken; }
    public boolean isActive() { return active; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setRole(Role role) { this.role = role; }
    public void setActive(boolean active) { this.active = active; }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
