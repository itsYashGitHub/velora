package com.velora.notification.service;

import com.velora.common.api.PagedResponse;
import com.velora.common.exception.ApiException;
import com.velora.notification.dto.NotificationResponse;
import com.velora.notification.entity.Notification;
import com.velora.notification.entity.NotificationSeverity;
import com.velora.notification.entity.NotificationStatus;
import com.velora.notification.entity.NotificationType;
import com.velora.notification.repository.NotificationRepository;
import com.velora.user.service.UserService;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class NotificationService {

    private static final int DEFAULT_PAGE_SIZE = 20;
    private static final int MAX_PAGE_SIZE = 100;

    private final NotificationRepository notificationRepository;
    private final NotificationWriter notificationWriter;
    private final UserService userService;

    public NotificationService(
            NotificationRepository notificationRepository,
            NotificationWriter notificationWriter,
            UserService userService
    ) {
        this.notificationRepository = notificationRepository;
        this.notificationWriter = notificationWriter;
        this.userService = userService;
    }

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
        return notificationWriter.createIfAbsent(
                userId,
                type,
                title,
                description,
                severity,
                relatedEntityType,
                relatedEntityId,
                dedupKey
        );
    }

    @Transactional(readOnly = true)
    public PagedResponse<NotificationResponse> listNotifications(
            UUID userId,
            NotificationStatus status,
            int page,
            int size
    ) {
        userService.findActiveUserById(userId);
        int safePage = Math.max(0, page);
        int safeSize = size <= 0 ? DEFAULT_PAGE_SIZE : Math.min(size, MAX_PAGE_SIZE);
        Pageable pageable = PageRequest.of(safePage, safeSize);

        Page<Notification> result = (status == null)
                ? notificationRepository.findByUserIdAndStatusNotOrderByCreatedAtDesc(
                        userId, NotificationStatus.DISMISSED, pageable)
                : notificationRepository.findByUserIdAndStatusOrderByCreatedAtDesc(
                        userId, status, pageable);

        List<NotificationResponse> items = result.getContent().stream()
                .map(NotificationResponse::from)
                .toList();
        return PagedResponse.from(result, items);
    }

    @Transactional(readOnly = true)
    public long getUnreadCount(UUID userId) {
        userService.findActiveUserById(userId);
        return notificationRepository.countByUserIdAndStatus(userId, NotificationStatus.UNREAD);
    }

    @Transactional
    public NotificationResponse markAsRead(UUID userId, UUID notificationId) {
        userService.findActiveUserById(userId);
        Notification notification = notificationRepository.findByIdAndUserId(notificationId, userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "NOTIFICATION_NOT_FOUND",
                        "Notification was not found."
                ));
        notification.markRead();
        return NotificationResponse.from(notificationRepository.saveAndFlush(notification));
    }

    @Transactional
    public int markAllAsRead(UUID userId) {
        userService.findActiveUserById(userId);
        return notificationRepository.markAllUnreadAsRead(userId, Instant.now());
    }

    @Transactional
    public NotificationResponse dismiss(UUID userId, UUID notificationId) {
        userService.findActiveUserById(userId);
        Notification notification = notificationRepository.findByIdAndUserId(notificationId, userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "NOTIFICATION_NOT_FOUND",
                        "Notification was not found."
                ));
        notification.dismiss();
        return NotificationResponse.from(notificationRepository.saveAndFlush(notification));
    }
}
