package com.velora.notification.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.velora.common.exception.ApiException;
import com.velora.notification.dto.NotificationResponse;
import com.velora.notification.entity.Notification;
import com.velora.notification.entity.NotificationSeverity;
import com.velora.notification.entity.NotificationStatus;
import com.velora.notification.entity.NotificationType;
import com.velora.notification.repository.NotificationRepository;
import com.velora.user.service.UserService;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

    @Mock
    private NotificationRepository notificationRepository;
    @Mock
    private UserService userService;

    @Test
    void preventsDuplicateNotificationsOnConstraintConflict() {
        NotificationWriter writer = new NotificationWriter(notificationRepository);
        UUID userId = UUID.randomUUID();
        when(notificationRepository.existsByUserIdAndDedupKey(userId, "budget:monthly:2026-12:80"))
                .thenReturn(false);
        when(notificationRepository.saveAndFlush(any(Notification.class)))
                .thenThrow(new DataIntegrityViolationException("duplicate key"));

        boolean created = writer.createIfAbsent(
                userId, NotificationType.BUDGET_WARNING, "80%", "Used 80%",
                NotificationSeverity.WARNING, "MONTHLY_BUDGET", null, "budget:monthly:2026-12:80"
        );
        assertThat(created).isFalse();
    }

    @Test
    void marksReadDismissesAndEnforcesUserIsolation() {
        NotificationWriter writer = new NotificationWriter(notificationRepository);
        NotificationService service = new NotificationService(notificationRepository, writer, userService);

        UUID ownerId = UUID.randomUUID();
        UUID otherUserId = UUID.randomUUID();
        UUID notifId = UUID.randomUUID();
        Notification notification = new Notification(
                ownerId, NotificationType.BUDGET_WARNING, "Budget at 80%", "Heads up",
                NotificationSeverity.WARNING, "MONTHLY_BUDGET", null, "dedup-1"
        );

        when(notificationRepository.findByIdAndUserId(notifId, ownerId)).thenReturn(Optional.of(notification));
        when(notificationRepository.saveAndFlush(notification)).thenReturn(notification);
        when(notificationRepository.findByIdAndUserId(notifId, otherUserId)).thenReturn(Optional.empty());

        NotificationResponse read = service.markAsRead(ownerId, notifId);
        assertThat(read.status()).isEqualTo(NotificationStatus.READ);
        assertThat(read.readAt()).isNotNull();

        NotificationResponse dismissed = service.dismiss(ownerId, notifId);
        assertThat(dismissed.status()).isEqualTo(NotificationStatus.DISMISSED);
        assertThat(dismissed.dismissedAt()).isNotNull();

        assertThatThrownBy(() -> service.markAsRead(otherUserId, notifId))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
    }
}
