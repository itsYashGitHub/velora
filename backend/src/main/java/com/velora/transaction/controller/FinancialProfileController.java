package com.velora.transaction.controller;

import com.velora.common.api.ApiResponse;
import com.velora.common.security.AuthenticatedUser;
import com.velora.insights.service.BudgetAlertService;
import com.velora.transaction.dto.BalanceSummaryResponse;
import com.velora.transaction.dto.CreateFinancialProfileRequest;
import com.velora.transaction.dto.FinancialProfileResponse;
import com.velora.transaction.dto.UpdateFinancialProfileRequest;
import com.velora.transaction.service.FinancialProfileService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/financial-profile")
@Tag(name = "Financial Profile", description = "Opening balance configuration and tracked balance summary")
@SecurityRequirement(name = "bearerAuth")
public class FinancialProfileController {

    private final FinancialProfileService financialProfileService;
    private final BudgetAlertService budgetAlertService;

    public FinancialProfileController(
            FinancialProfileService financialProfileService,
            BudgetAlertService budgetAlertService
    ) {
        this.financialProfileService = financialProfileService;
        this.budgetAlertService = budgetAlertService;
    }

    @PostMapping
    @Operation(summary = "Initialize the authenticated user's financial profile")
    public ResponseEntity<ApiResponse<FinancialProfileResponse>> createProfile(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CreateFinancialProfileRequest body,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        FinancialProfileResponse created = financialProfileService.createProfile(userId, body);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(created, request.getRequestURI()));
    }

    @GetMapping
    @Operation(summary = "Get the authenticated user's financial profile")
    public ResponseEntity<ApiResponse<FinancialProfileResponse>> getProfile(
            @AuthenticationPrincipal Jwt jwt,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        FinancialProfileResponse profile = financialProfileService.getProfile(userId);
        return ResponseEntity.ok(ApiResponse.ok(profile, request.getRequestURI()));
    }

    @PatchMapping
    @Operation(summary = "Update the authenticated user's opening balance or opening balance date")
    public ResponseEntity<ApiResponse<FinancialProfileResponse>> updateProfile(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody UpdateFinancialProfileRequest body,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        FinancialProfileResponse updated = financialProfileService.updateProfile(userId, body);
        budgetAlertService.evaluateForUserSafely(userId);
        return ResponseEntity.ok(ApiResponse.ok(updated, request.getRequestURI()));
    }

    @GetMapping("/balance")
    @Operation(summary = "Get the authenticated user's calculated overall tracked balance")
    public ResponseEntity<ApiResponse<BalanceSummaryResponse>> getBalanceSummary(
            @AuthenticationPrincipal Jwt jwt,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        BalanceSummaryResponse summary = financialProfileService.getBalanceSummary(userId);
        return ResponseEntity.ok(ApiResponse.ok(summary, request.getRequestURI()));
    }
}
