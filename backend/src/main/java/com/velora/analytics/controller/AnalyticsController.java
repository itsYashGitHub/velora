package com.velora.analytics.controller;

import com.velora.analytics.dto.CategorySpendingResponse;
import com.velora.analytics.dto.MonthlyAnalyticsSummaryResponse;
import com.velora.analytics.dto.MonthlyComparisonResponse;
import com.velora.analytics.service.AnalyticsService;
import com.velora.common.api.ApiResponse;
import com.velora.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/analytics")
@Tag(name = "Analytics", description = "Monthly cash-flow summaries, category breakdowns, and comparisons")
@SecurityRequirement(name = "bearerAuth")
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    public AnalyticsController(AnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/monthly-summary")
    @Operation(summary = "Get income, expenses, net savings, and budget progress for a month")
    public ResponseEntity<ApiResponse<MonthlyAnalyticsSummaryResponse>> getMonthlySummary(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) String yearMonth,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                analyticsService.getMonthlySummary(userId, yearMonth),
                request.getRequestURI()
        ));
    }

    @GetMapping("/category-spending")
    @Operation(summary = "Get expense distribution grouped by category sorted descending")
    public ResponseEntity<ApiResponse<CategorySpendingResponse>> getCategorySpending(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) String yearMonth,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                analyticsService.getCategorySpending(userId, yearMonth),
                request.getRequestURI()
        ));
    }

    @GetMapping("/monthly-comparison")
    @Operation(summary = "Get historical monthly income vs expenses comparison")
    public ResponseEntity<ApiResponse<MonthlyComparisonResponse>> getMonthlyComparison(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) String endYearMonth,
            @RequestParam(defaultValue = "6") int months,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                analyticsService.getMonthlyComparison(userId, endYearMonth, months),
                request.getRequestURI()
        ));
    }
}
