package com.velora.transaction.controller;

import com.velora.category.entity.TransactionType;
import com.velora.common.api.ApiResponse;
import com.velora.common.api.PagedResponse;
import com.velora.common.security.AuthenticatedUser;
import com.velora.insights.service.BudgetAlertService;
import com.velora.transaction.dto.CreateTransactionRequest;
import com.velora.transaction.dto.TransactionResponse;
import com.velora.transaction.dto.UpdateTransactionRequest;
import com.velora.transaction.entity.PaymentMethod;
import com.velora.transaction.service.TransactionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/transactions")
@Tag(name = "Transactions", description = "Income and expense transaction tracking")
@SecurityRequirement(name = "bearerAuth")
public class TransactionController {

    private final TransactionService transactionService;
    private final BudgetAlertService budgetAlertService;

    public TransactionController(
            TransactionService transactionService,
            BudgetAlertService budgetAlertService
    ) {
        this.transactionService = transactionService;
        this.budgetAlertService = budgetAlertService;
    }

    @PostMapping
    @Operation(summary = "Create an income or expense transaction")
    public ResponseEntity<ApiResponse<TransactionResponse>> createTransaction(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CreateTransactionRequest body,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        TransactionResponse created = transactionService.createTransaction(userId, body);
        budgetAlertService.evaluateForUserSafely(userId);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(created, request.getRequestURI()));
    }

    @GetMapping
    @Operation(summary = "List transactions belonging to the authenticated user with optional filters")
    public ResponseEntity<ApiResponse<PagedResponse<TransactionResponse>>> listTransactions(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) TransactionType type,
            @RequestParam(required = false) UUID categoryId,
            @RequestParam(required = false) PaymentMethod paymentMethod,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "transactionDate") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        PagedResponse<TransactionResponse> results = transactionService.listTransactions(
                userId,
                type,
                categoryId,
                paymentMethod,
                fromDate,
                toDate,
                page,
                size,
                sortBy,
                sortDir
        );
        return ResponseEntity.ok(ApiResponse.ok(results, request.getRequestURI()));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Retrieve a single transaction owned by the authenticated user")
    public ResponseEntity<ApiResponse<TransactionResponse>> getTransaction(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        TransactionResponse transaction = transactionService.getTransaction(userId, id);
        return ResponseEntity.ok(ApiResponse.ok(transaction, request.getRequestURI()));
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Update an existing transaction owned by the authenticated user")
    public ResponseEntity<ApiResponse<TransactionResponse>> updateTransaction(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateTransactionRequest body,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        TransactionResponse updated = transactionService.updateTransaction(userId, id, body);
        budgetAlertService.evaluateForUserSafely(userId);
        return ResponseEntity.ok(ApiResponse.ok(updated, request.getRequestURI()));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a transaction owned by the authenticated user")
    public ResponseEntity<ApiResponse<Map<String, Boolean>>> deleteTransaction(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        transactionService.deleteTransaction(userId, id);
        budgetAlertService.evaluateForUserSafely(userId);
        return ResponseEntity.ok(ApiResponse.ok(Map.of("deleted", true), request.getRequestURI()));
    }
}
