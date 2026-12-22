package com.velora.notification.controller;

import com.velora.common.api.ApiResponse;
import com.velora.common.api.PagedResponse;
import com.velora.common.security.AuthenticatedUser;
import com.velora.insights.service.BudgetAlertService;
import com.velora.notification.dto.NotificationEvaluationResponse;
import com.velora.notification.dto.NotificationResponse;
import com.velora.notification.dto.UnreadCountResponse;
import com.velora.notification.entity.NotificationStatus;
import com.velora.notification.service.NotificationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/notifications")
@Tag(name = "Notifications", description = "Persistent in-app notifications with deduplication and lifecycle actions")
@SecurityRequirement(name = "bearerAuth")
public class NotificationController {

    private final NotificationService notificationService;
    private final BudgetAlertService budgetAlertService;

    public NotificationController(
            NotificationService notificationService,
            BudgetAlertService budgetAlertService
    ) {
        this.notificationService = notificationService;
        this.budgetAlertService = budgetAlertService;
    }

    @GetMapping
    @Operation(summary = "List paginated in-app notifications for the authenticated user")
    public ResponseEntity<ApiResponse<PagedResponse<NotificationResponse>>> listNotifications(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) NotificationStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                notificationService.listNotifications(userId, status, page, size),
                request.getRequestURI()
        ));
    }

    @GetMapping("/unread-count")
    @Operation(summary = "Get the count of unread notifications for the authenticated user")
    public ResponseEntity<ApiResponse<UnreadCountResponse>> getUnreadCount(
            @AuthenticationPrincipal Jwt jwt,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        long count = notificationService.getUnreadCount(userId);
        return ResponseEntity.ok(ApiResponse.ok(new UnreadCountResponse(count), request.getRequestURI()));
    }

    @PatchMapping("/{id}/read")
    @Operation(summary = "Mark a notification as read")
    public ResponseEntity<ApiResponse<NotificationResponse>> markRead(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                notificationService.markAsRead(userId, id),
                request.getRequestURI()
        ));
    }

    @PatchMapping("/read-all")
    @Operation(summary = "Mark all unread notifications as read")
    public ResponseEntity<ApiResponse<Map<String, Integer>>> markAllRead(
            @AuthenticationPrincipal Jwt jwt,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        int updatedCount = notificationService.markAllAsRead(userId);
        return ResponseEntity.ok(ApiResponse.ok(Map.of("updatedCount", updatedCount), request.getRequestURI()));
    }

    @PatchMapping("/{id}/dismiss")
    @Operation(summary = "Dismiss a notification")
    public ResponseEntity<ApiResponse<NotificationResponse>> dismiss(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                notificationService.dismiss(userId, id),
                request.getRequestURI()
        ));
    }

    @PostMapping("/evaluate")
    @Operation(summary = "Evaluate budget alerts, unusual spending, low balance, and upcoming reminders on demand")
    public ResponseEntity<ApiResponse<NotificationEvaluationResponse>> evaluate(
            @AuthenticationPrincipal Jwt jwt,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        int createdCount = budgetAlertService.evaluateForUser(userId);
        return ResponseEntity.ok(ApiResponse.ok(
                new NotificationEvaluationResponse(createdCount),
                request.getRequestURI()
        ));
    }
}
