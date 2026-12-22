package com.velora.notification.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "notifications")
public class Notification {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Enumerated(EnumType.STRING)
    @Column(name = "type", nullable = false, length = 32)
    private NotificationType type;

    @Column(name = "title", nullable = false, length = 140)
    private String title;

    @Column(name = "description", nullable = false, length = 600)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "severity", nullable = false, length = 16)
    private NotificationSeverity severity;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 16)
    private NotificationStatus status = NotificationStatus.UNREAD;

    @Column(name = "related_entity_type", length = 40)
    private String relatedEntityType;

    @Column(name = "related_entity_id")
    private UUID relatedEntityId;

    @Column(name = "dedup_key", nullable = false, length = 180)
    private String dedupKey;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "read_at")
    private Instant readAt;

    @Column(name = "dismissed_at")
    private Instant dismissedAt;

    protected Notification() {
    }

    public Notification(
            UUID userId,
            NotificationType type,
            String title,
            String description,
            NotificationSeverity severity,
            String relatedEntityType,
            UUID relatedEntityId,
            String dedupKey
    ) {
        this.userId = userId;
        this.type = type;
        this.title = truncate(title.trim(), 140);
        this.description = truncate(description.trim(), 600);
        this.severity = severity;
        this.status = NotificationStatus.UNREAD;
        this.relatedEntityType = relatedEntityType == null ? null : truncate(relatedEntityType.trim(), 40);
        this.relatedEntityId = relatedEntityId;
        this.dedupKey = truncate(dedupKey.trim(), 180);
    }

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public void markRead() {
        if (this.status == NotificationStatus.UNREAD) {
            this.status = NotificationStatus.READ;
            this.readAt = Instant.now();
        }
    }

    public void dismiss() {
        if (this.status != NotificationStatus.DISMISSED) {
            Instant now = Instant.now();
            this.status = NotificationStatus.DISMISSED;
            if (this.readAt == null) {
                this.readAt = now;
            }
            this.dismissedAt = now;
        }
    }

    private static String truncate(String value, int maxLength) {
        if (value.length() <= maxLength) {
            return value;
        }
        return value.substring(0, maxLength - 1) + "…";
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public NotificationType getType() {
        return type;
    }

    public String getTitle() {
        return title;
    }

    public String getDescription() {
        return description;
    }

    public NotificationSeverity getSeverity() {
        return severity;
    }

    public NotificationStatus getStatus() {
        return status;
    }

    public String getRelatedEntityType() {
        return relatedEntityType;
    }

    public UUID getRelatedEntityId() {
        return relatedEntityId;
    }

    public String getDedupKey() {
        return dedupKey;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getReadAt() {
        return readAt;
    }

    public Instant getDismissedAt() {
        return dismissedAt;
    }
}
