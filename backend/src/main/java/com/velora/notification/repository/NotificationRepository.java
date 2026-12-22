package com.velora.notification.repository;

import com.velora.notification.entity.Notification;
import com.velora.notification.entity.NotificationStatus;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface NotificationRepository extends JpaRepository<Notification, UUID> {

    boolean existsByUserIdAndDedupKey(UUID userId, String dedupKey);

    Optional<Notification> findByIdAndUserId(UUID id, UUID userId);

    Page<Notification> findByUserIdOrderByCreatedAtDesc(UUID userId, Pageable pageable);

    Page<Notification> findByUserIdAndStatusOrderByCreatedAtDesc(
            UUID userId,
            NotificationStatus status,
            Pageable pageable
    );

    Page<Notification> findByUserIdAndStatusNotOrderByCreatedAtDesc(
            UUID userId,
            NotificationStatus excludedStatus,
            Pageable pageable
    );

    long countByUserIdAndStatus(UUID userId, NotificationStatus status);

    @Modifying
    @Query("""
            UPDATE Notification n
            SET n.status = com.velora.notification.entity.NotificationStatus.READ,
                n.readAt = :readAt
            WHERE n.userId = :userId
              AND n.status = com.velora.notification.entity.NotificationStatus.UNREAD
            """)
    int markAllUnreadAsRead(@Param("userId") UUID userId, @Param("readAt") Instant readAt);
}
