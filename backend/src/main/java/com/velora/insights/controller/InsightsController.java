package com.velora.insights.controller;

import com.velora.common.api.ApiResponse;
import com.velora.common.security.AuthenticatedUser;
import com.velora.insights.dto.BalanceProjectionResponse;
import com.velora.insights.dto.FinancialHealthResponse;
import com.velora.insights.dto.InsightsOverviewResponse;
import com.velora.insights.dto.SpendingInsightsResponse;
import com.velora.insights.service.BalanceProjectionService;
import com.velora.insights.service.FinancialHealthService;
import com.velora.insights.service.SpendingInsightService;
import com.velora.notification.service.NotificationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.time.YearMonth;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/insights")
@Tag(name = "Insights", description = "Deterministic spending insights, month-end balance projections, and financial health")
@SecurityRequirement(name = "bearerAuth")
public class InsightsController {

    private final SpendingInsightService spendingInsightService;
    private final BalanceProjectionService balanceProjectionService;
    private final FinancialHealthService financialHealthService;
    private final NotificationService notificationService;

    public InsightsController(
            SpendingInsightService spendingInsightService,
            BalanceProjectionService balanceProjectionService,
            FinancialHealthService financialHealthService,
            NotificationService notificationService
    ) {
        this.spendingInsightService = spendingInsightService;
        this.balanceProjectionService = balanceProjectionService;
        this.financialHealthService = financialHealthService;
        this.notificationService = notificationService;
    }

    @GetMapping
    @Operation(summary = "Get combined spending insights, projection, financial health, and unread alert count")
    public ResponseEntity<ApiResponse<InsightsOverviewResponse>> getOverview(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) String yearMonth,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        SpendingInsightsResponse spending = spendingInsightService.getSpendingInsights(userId, yearMonth);
        BalanceProjectionResponse projection = balanceProjectionService.getBalanceProjection(userId, spending.yearMonth());
        FinancialHealthResponse health = financialHealthService.buildFromSpending(
                userId,
                YearMonth.parse(spending.yearMonth()),
                spending.preferredCurrency(),
                spending
        );
        long unread = notificationService.getUnreadCount(userId);
        InsightsOverviewResponse response = new InsightsOverviewResponse(
                spending.yearMonth(),
                spending.preferredCurrency(),
                spending,
                projection,
                health,
                unread
        );
        return ResponseEntity.ok(ApiResponse.ok(response, request.getRequestURI()));
    }

    @GetMapping("/spending")
    @Operation(summary = "Get month-over-month spending insights, category comparisons, recurring summary, and unusual spending")
    public ResponseEntity<ApiResponse<SpendingInsightsResponse>> getSpendingInsights(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) String yearMonth,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                spendingInsightService.getSpendingInsights(userId, yearMonth),
                request.getRequestURI()
        ));
    }

    @GetMapping("/projection")
    @Operation(summary = "Get transparent projected month-end balance breakdown")
    public ResponseEntity<ApiResponse<BalanceProjectionResponse>> getProjection(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) String yearMonth,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                balanceProjectionService.getBalanceProjection(userId, yearMonth),
                request.getRequestURI()
        ));
    }

    @GetMapping("/financial-health")
    @Operation(summary = "Get transparent financial health indicators without arbitrary numeric scores")
    public ResponseEntity<ApiResponse<FinancialHealthResponse>> getFinancialHealth(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) String yearMonth,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                financialHealthService.getFinancialHealth(userId, yearMonth),
                request.getRequestURI()
        ));
    }
}
