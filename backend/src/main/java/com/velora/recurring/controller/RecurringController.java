package com.velora.recurring.controller;

import com.velora.common.api.ApiResponse;
import com.velora.common.security.AuthenticatedUser;
import com.velora.recurring.dto.CreateRecurringExpenseRequest;
import com.velora.recurring.dto.CreateRecurringIncomeRequest;
import com.velora.recurring.dto.RecurringExpenseResponse;
import com.velora.recurring.dto.RecurringIncomeResponse;
import com.velora.recurring.dto.UpcomingRecurringResponse;
import com.velora.recurring.dto.UpdateRecurringExpenseRequest;
import com.velora.recurring.dto.UpdateRecurringIncomeRequest;
import com.velora.recurring.entity.RecurringExpenseKind;
import com.velora.recurring.entity.RecurringScheduleStatus;
import com.velora.recurring.service.RecurringGenerationService;
import com.velora.recurring.service.RecurringScheduleService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/recurring")
@Tag(name = "Recurring Schedules", description = "Recurring income, EMIs, subscriptions, and upcoming expected entries")
@SecurityRequirement(name = "bearerAuth")
public class RecurringController {

    private final RecurringScheduleService scheduleService;
    private final RecurringGenerationService generationService;

    public RecurringController(
            RecurringScheduleService scheduleService,
            RecurringGenerationService generationService
    ) {
        this.scheduleService = scheduleService;
        this.generationService = generationService;
    }

    // ---- Recurring Income ----

    @PostMapping("/income")
    @Operation(summary = "Create a recurring income schedule")
    public ResponseEntity<ApiResponse<RecurringIncomeResponse>> createIncome(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CreateRecurringIncomeRequest body,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        RecurringIncomeResponse created = scheduleService.createIncomeSchedule(userId, body);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(created, request.getRequestURI()));
    }

    @GetMapping("/income")
    @Operation(summary = "List recurring income schedules for the authenticated user")
    public ResponseEntity<ApiResponse<List<RecurringIncomeResponse>>> listIncome(
            @AuthenticationPrincipal Jwt jwt,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(scheduleService.listIncomeSchedules(userId), request.getRequestURI()));
    }

    @GetMapping("/income/{id}")
    @Operation(summary = "Get a recurring income schedule by ID")
    public ResponseEntity<ApiResponse<RecurringIncomeResponse>> getIncome(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(scheduleService.getIncomeSchedule(userId, id), request.getRequestURI()));
    }

    @PatchMapping("/income/{id}")
    @Operation(summary = "Update a recurring income schedule (applies to future occurrences)")
    public ResponseEntity<ApiResponse<RecurringIncomeResponse>> updateIncome(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateRecurringIncomeRequest body,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                scheduleService.updateIncomeSchedule(userId, id, body),
                request.getRequestURI()
        ));
    }

    @PostMapping("/income/{id}/pause")
    @Operation(summary = "Pause a recurring income schedule")
    public ResponseEntity<ApiResponse<RecurringIncomeResponse>> pauseIncome(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                scheduleService.changeIncomeStatus(userId, id, RecurringScheduleStatus.PAUSED),
                request.getRequestURI()
        ));
    }

    @PostMapping("/income/{id}/resume")
    @Operation(summary = "Resume a paused recurring income schedule")
    public ResponseEntity<ApiResponse<RecurringIncomeResponse>> resumeIncome(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                scheduleService.changeIncomeStatus(userId, id, RecurringScheduleStatus.ACTIVE),
                request.getRequestURI()
        ));
    }

    @PostMapping("/income/{id}/cancel")
    @Operation(summary = "Cancel a recurring income schedule")
    public ResponseEntity<ApiResponse<RecurringIncomeResponse>> cancelIncome(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                scheduleService.changeIncomeStatus(userId, id, RecurringScheduleStatus.CANCELLED),
                request.getRequestURI()
        ));
    }

    // ---- Recurring Expenses (EMI & Subscriptions) ----

    @PostMapping("/expenses")
    @Operation(summary = "Create an EMI or subscription recurring expense schedule")
    public ResponseEntity<ApiResponse<RecurringExpenseResponse>> createExpense(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CreateRecurringExpenseRequest body,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        RecurringExpenseResponse created = scheduleService.createExpenseSchedule(userId, body);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(created, request.getRequestURI()));
    }

    @GetMapping("/expenses")
    @Operation(summary = "List recurring expense schedules (optionally filtered by EMI or SUBSCRIPTION)")
    public ResponseEntity<ApiResponse<List<RecurringExpenseResponse>>> listExpenses(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) RecurringExpenseKind kind,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                scheduleService.listExpenseSchedules(userId, kind),
                request.getRequestURI()
        ));
    }

    @GetMapping("/expenses/{id}")
    @Operation(summary = "Get a recurring expense schedule by ID")
    public ResponseEntity<ApiResponse<RecurringExpenseResponse>> getExpense(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(scheduleService.getExpenseSchedule(userId, id), request.getRequestURI()));
    }

    @PatchMapping("/expenses/{id}")
    @Operation(summary = "Update an EMI or subscription schedule (applies to future occurrences)")
    public ResponseEntity<ApiResponse<RecurringExpenseResponse>> updateExpense(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateRecurringExpenseRequest body,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                scheduleService.updateExpenseSchedule(userId, id, body),
                request.getRequestURI()
        ));
    }

    @PostMapping("/expenses/{id}/pause")
    @Operation(summary = "Pause a recurring expense schedule")
    public ResponseEntity<ApiResponse<RecurringExpenseResponse>> pauseExpense(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                scheduleService.changeExpenseStatus(userId, id, RecurringScheduleStatus.PAUSED),
                request.getRequestURI()
        ));
    }

    @PostMapping("/expenses/{id}/resume")
    @Operation(summary = "Resume a paused recurring expense schedule")
    public ResponseEntity<ApiResponse<RecurringExpenseResponse>> resumeExpense(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                scheduleService.changeExpenseStatus(userId, id, RecurringScheduleStatus.ACTIVE),
                request.getRequestURI()
        ));
    }

    @PostMapping("/expenses/{id}/cancel")
    @Operation(summary = "Cancel a recurring expense schedule")
    public ResponseEntity<ApiResponse<RecurringExpenseResponse>> cancelExpense(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                scheduleService.changeExpenseStatus(userId, id, RecurringScheduleStatus.CANCELLED),
                request.getRequestURI()
        ));
    }

    // ---- Upcoming & Manual Idempotent Catch-up ----

    @GetMapping("/upcoming")
    @Operation(summary = "List upcoming expected recurring income and expenses")
    public ResponseEntity<ApiResponse<UpcomingRecurringResponse>> getUpcoming(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "30") int days,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                scheduleService.getUpcomingOverview(userId, days),
                request.getRequestURI()
        ));
    }

    @PostMapping("/process-due")
    @Operation(summary = "Idempotently process due recurring schedules for the authenticated user")
    public ResponseEntity<ApiResponse<Map<String, Integer>>> processDue(
            @AuthenticationPrincipal Jwt jwt,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        int generated = generationService.processDueForUser(userId);
        return ResponseEntity.ok(ApiResponse.ok(Map.of("generatedCount", generated), request.getRequestURI()));
    }
}
