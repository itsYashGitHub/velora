package com.velora.notification.dto;

import com.velora.notification.entity.Notification;
import com.velora.notification.entity.NotificationSeverity;
import com.velora.notification.entity.NotificationStatus;
import com.velora.notification.entity.NotificationType;
import java.time.Instant;
import java.util.UUID;

public record NotificationResponse(
        UUID id,
        NotificationType type,
        String title,
        String description,
        NotificationSeverity severity,
        NotificationStatus status,
        String relatedEntityType,
        UUID relatedEntityId,
        Instant createdAt,
        Instant readAt,
        Instant dismissedAt
) {
    public static NotificationResponse from(Notification notification) {
        return new NotificationResponse(
                notification.getId(),
                notification.getType(),
                notification.getTitle(),
                notification.getDescription(),
                notification.getSeverity(),
                notification.getStatus(),
                notification.getRelatedEntityType(),
                notification.getRelatedEntityId(),
                notification.getCreatedAt(),
                notification.getReadAt(),
                notification.getDismissedAt()
        );
    }
}
