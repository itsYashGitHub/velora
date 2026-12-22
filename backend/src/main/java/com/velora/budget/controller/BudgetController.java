package com.velora.budget.controller;

import com.velora.budget.dto.CategoryBudgetProgressResponse;
import com.velora.budget.dto.MonthlyBudgetProgressResponse;
import com.velora.budget.dto.UpsertCategoryBudgetRequest;
import com.velora.budget.dto.UpsertMonthlyBudgetRequest;
import com.velora.budget.service.BudgetService;
import com.velora.common.api.ApiResponse;
import com.velora.common.security.AuthenticatedUser;
import com.velora.insights.service.BudgetAlertService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/budgets")
@Tag(name = "Budgets", description = "Monthly overall budgets and category-wise expense limits")
@SecurityRequirement(name = "bearerAuth")
public class BudgetController {

    private final BudgetService budgetService;
    private final BudgetAlertService budgetAlertService;

    public BudgetController(BudgetService budgetService, BudgetAlertService budgetAlertService) {
        this.budgetService = budgetService;
        this.budgetAlertService = budgetAlertService;
    }

    @PutMapping("/monthly")
    @Operation(summary = "Create, update, or disable the overall budget for a specific month")
    public ResponseEntity<ApiResponse<MonthlyBudgetProgressResponse>> upsertMonthly(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody UpsertMonthlyBudgetRequest body,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        MonthlyBudgetProgressResponse saved = budgetService.upsertMonthlyBudget(userId, body);
        budgetAlertService.evaluateForUserSafely(userId);
        return ResponseEntity.ok(ApiResponse.ok(saved, request.getRequestURI()));
    }

    @GetMapping("/monthly")
    @Operation(summary = "Get monthly budget progress for the selected month (defaults to user's current month)")
    public ResponseEntity<ApiResponse<MonthlyBudgetProgressResponse>> getMonthly(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) String yearMonth,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                budgetService.getMonthlyBudgetProgress(userId, yearMonth),
                request.getRequestURI()
        ));
    }

    @GetMapping("/monthly/history")
    @Operation(summary = "List historical configured monthly budgets with actual spending")
    public ResponseEntity<ApiResponse<List<MonthlyBudgetProgressResponse>>> getMonthlyHistory(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "6") int months,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                budgetService.listHistoricalMonthlyBudgets(userId, months),
                request.getRequestURI()
        ));
    }

    @PutMapping("/categories")
    @Operation(summary = "Create or update a monthly expense category budget")
    public ResponseEntity<ApiResponse<CategoryBudgetProgressResponse>> upsertCategoryBudget(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody UpsertCategoryBudgetRequest body,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        CategoryBudgetProgressResponse saved = budgetService.upsertCategoryBudget(userId, body);
        budgetAlertService.evaluateForUserSafely(userId);
        return ResponseEntity.ok(ApiResponse.ok(saved, request.getRequestURI()));
    }

    @GetMapping("/categories")
    @Operation(summary = "List category budgets and actual spending progress for a month")
    public ResponseEntity<ApiResponse<List<CategoryBudgetProgressResponse>>> listCategoryBudgets(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) String yearMonth,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                budgetService.listCategoryBudgetProgress(userId, yearMonth),
                request.getRequestURI()
        ));
    }

    @DeleteMapping("/categories/{id}")
    @Operation(summary = "Delete a category budget owned by the authenticated user")
    public ResponseEntity<ApiResponse<Map<String, Boolean>>> deleteCategoryBudget(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        budgetService.deleteCategoryBudget(userId, id);
        return ResponseEntity.ok(ApiResponse.ok(Map.of("deleted", true), request.getRequestURI()));
    }
}
