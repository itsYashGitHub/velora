package com.velora.notification.service;

import com.velora.notification.entity.Notification;
import com.velora.notification.entity.NotificationSeverity;
import com.velora.notification.entity.NotificationType;
import com.velora.notification.repository.NotificationRepository;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Isolated writer using REQUIRES_NEW so a concurrent unique-constraint conflict on
 * (user_id, dedup_key) never rolls back or pollutes the caller's Hibernate session.
 */
@Service
public class NotificationWriter {

    private final NotificationRepository notificationRepository;

    public NotificationWriter(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean createIfAbsent(
            UUID userId,
            NotificationType type,
            String title,
            String description,
            NotificationSeverity severity,
            String relatedEntityType,
            UUID relatedEntityId,
            String dedupKey
    ) {
        if (notificationRepository.existsByUserIdAndDedupKey(userId, dedupKey)) {
            return false;
        }
        try {
            Notification notification = new Notification(
                    userId,
                    type,
                    title,
                    description,
                    severity,
                    relatedEntityType,
                    relatedEntityId,
                    dedupKey
            );
            notificationRepository.saveAndFlush(notification);
            return true;
        } catch (DataIntegrityViolationException ex) {
            return false;
        }
    }
}
