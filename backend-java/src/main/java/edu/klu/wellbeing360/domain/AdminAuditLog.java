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
@Table(name = "\"AdminAuditLog\"")
public class AdminAuditLog {
    @Id
    @Column(columnDefinition = "text")
    private String id;
    @Column(name = "\"adminEmail\"", columnDefinition = "text", nullable = false)
    private String adminEmail;
    @Column(columnDefinition = "text", nullable = false)
    private String action;
    @Column(name = "\"targetEmail\"", columnDefinition = "text", nullable = false)
    private String targetEmail;
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.NAMED_ENUM)
    @Column(name = "\"targetRole\"", columnDefinition = "\"Role\"", nullable = false)
    private Role targetRole;
    @Column(columnDefinition = "text", nullable = false)
    private String details;
    @Column(name = "\"createdAt\"", columnDefinition = "timestamp(3)", nullable = false)
    private LocalDateTime createdAt;

    protected AdminAuditLog() {}

    public AdminAuditLog(String id, String adminEmail, String action, String targetEmail,
                         Role targetRole, String details, LocalDateTime createdAt) {
        this.id = id;
        this.adminEmail = adminEmail;
        this.action = action;
        this.targetEmail = targetEmail;
        this.targetRole = targetRole;
        this.details = details;
        this.createdAt = createdAt;
    }

    public String getId() { return id; }
    public String getAdminEmail() { return adminEmail; }
    public String getAction() { return action; }
    public String getTargetEmail() { return targetEmail; }
    public Role getTargetRole() { return targetRole; }
    public String getDetails() { return details; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
