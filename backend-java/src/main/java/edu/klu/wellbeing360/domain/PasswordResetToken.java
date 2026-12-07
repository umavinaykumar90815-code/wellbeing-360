package edu.klu.wellbeing360.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

@Entity
@Table(name = "\"PasswordResetToken\"")
public class PasswordResetToken {
    @Id
    @Column(columnDefinition = "text")
    private String id;
    @Column(name = "\"userId\"", columnDefinition = "text", nullable = false)
    private String userId;
    @Column(name = "\"tokenHash\"", columnDefinition = "text", nullable = false, unique = true)
    private String tokenHash;
    @Column(name = "\"expiresAt\"", columnDefinition = "timestamp(3)", nullable = false)
    private LocalDateTime expiresAt;
    @Column(name = "\"usedAt\"", columnDefinition = "timestamp(3)")
    private LocalDateTime usedAt;
    @Column(name = "\"createdAt\"", columnDefinition = "timestamp(3)", nullable = false)
    private LocalDateTime createdAt;

    protected PasswordResetToken() {}

    public PasswordResetToken(String id, String userId, String tokenHash,
                              LocalDateTime expiresAt, LocalDateTime createdAt) {
        this.id = id;
        this.userId = userId;
        this.tokenHash = tokenHash;
        this.expiresAt = expiresAt;
        this.createdAt = createdAt;
    }

    public String getId() { return id; }
    public String getUserId() { return userId; }
    public String getTokenHash() { return tokenHash; }
    public LocalDateTime getExpiresAt() { return expiresAt; }
    public LocalDateTime getUsedAt() { return usedAt; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setUsedAt(LocalDateTime usedAt) { this.usedAt = usedAt; }
}
