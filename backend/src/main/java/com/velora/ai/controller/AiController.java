package com.velora.ai.controller;

import com.velora.ai.dto.AiDtos.AffordabilityCheckRequest;
import com.velora.ai.dto.AiDtos.AffordabilityResponse;
import com.velora.ai.dto.AiDtos.ConversationDetailResponse;
import com.velora.ai.dto.AiDtos.ConversationSummaryResponse;
import com.velora.ai.dto.AiDtos.CreateConversationRequest;
import com.velora.ai.dto.AiDtos.GenerateMonthlyReviewRequest;
import com.velora.ai.dto.AiDtos.MonthlyReviewResponse;
import com.velora.ai.dto.AiDtos.SendMessageRequest;
import com.velora.ai.dto.AiDtos.SendMessageResponse;
import com.velora.ai.dto.AiStatusResponse;
import com.velora.ai.service.AiConversationService;
import com.velora.ai.service.AiMonthlyReviewService;
import com.velora.common.api.ApiResponse;
import com.velora.common.api.PagedResponse;
import com.velora.common.exception.ApiException;
import com.velora.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/ai")
@Tag(name = "Velora AI", description = "Personal financial assistant, purchase affordability checks, and monthly AI reviews")
@SecurityRequirement(name = "bearerAuth")
public class AiController {

    private final AiConversationService conversationService;
    private final AiMonthlyReviewService monthlyReviewService;

    public AiController(
            AiConversationService conversationService,
            AiMonthlyReviewService monthlyReviewService
    ) {
        this.conversationService = conversationService;
        this.monthlyReviewService = monthlyReviewService;
    }

    @GetMapping("/status")
    @Operation(summary = "Check whether Velora AI is enabled and configured on the server")
    public ResponseEntity<ApiResponse<AiStatusResponse>> getStatus(
            @AuthenticationPrincipal Jwt jwt,
            HttpServletRequest request
    ) {
        AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(conversationService.getStatus(), request.getRequestURI()));
    }

    @PostMapping("/conversations")
    @Operation(summary = "Start a new Velora AI conversation")
    public ResponseEntity<ApiResponse<ConversationSummaryResponse>> createConversation(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody(required = false) CreateConversationRequest body,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        ConversationSummaryResponse created = conversationService.createConversation(
                userId, body != null ? body.title() : null);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(created, request.getRequestURI()));
    }

    @GetMapping("/conversations")
    @Operation(summary = "List paginated conversations belonging to the authenticated user")
    public ResponseEntity<ApiResponse<PagedResponse<ConversationSummaryResponse>>> listConversations(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                conversationService.listConversations(userId, page, size),
                request.getRequestURI()
        ));
    }

    @GetMapping("/conversations/{conversationId}")
    @Operation(summary = "Retrieve a conversation and its persisted messages")
    public ResponseEntity<ApiResponse<ConversationDetailResponse>> getConversation(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID conversationId,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        return ResponseEntity.ok(ApiResponse.ok(
                conversationService.getConversation(userId, conversationId),
                request.getRequestURI()
        ));
    }

    @DeleteMapping("/conversations/{conversationId}")
    @Operation(summary = "Delete a conversation owned by the authenticated user")
    public ResponseEntity<ApiResponse<Map<String, Boolean>>> deleteConversation(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID conversationId,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        conversationService.deleteConversation(userId, conversationId);
        return ResponseEntity.ok(ApiResponse.ok(Map.of("deleted", true), request.getRequestURI()));
    }

    @PostMapping("/conversations/{conversationId}/messages")
    @Operation(summary = "Send a message to Velora AI with fresh aggregated financial context")
    public ResponseEntity<ApiResponse<SendMessageResponse>> sendMessage(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID conversationId,
            @Valid @RequestBody SendMessageRequest body,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        SendMessageResponse response = conversationService.sendMessage(userId, conversationId, body.content());
        return ResponseEntity.ok(ApiResponse.ok(response, request.getRequestURI()));
    }

    @PostMapping("/affordability-check")
    @Operation(summary = "Run a deterministic purchase affordability check with optional AI explanation")
    public ResponseEntity<ApiResponse<AffordabilityResponse>> checkAffordability(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody AffordabilityCheckRequest body,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        AffordabilityResponse result = conversationService.checkAffordabilityWithExplanation(
                userId, body.amount(), body.description());
        return ResponseEntity.ok(ApiResponse.ok(result, request.getRequestURI()));
    }

    @GetMapping("/monthly-review")
    @Operation(summary = "Fetch a cached monthly review if valid (does not invoke the LLM)")
    public ResponseEntity<ApiResponse<MonthlyReviewResponse>> getCachedMonthlyReview(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam String yearMonth,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        MonthlyReviewResponse review = monthlyReviewService.getCachedReview(userId, yearMonth)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "MONTHLY_REVIEW_NOT_CACHED",
                        "No up-to-date cached review exists for this month yet."
                ));
        return ResponseEntity.ok(ApiResponse.ok(review, request.getRequestURI()));
    }

    @PostMapping("/monthly-review")
    @Operation(summary = "Generate (or return valid cached) monthly AI financial review")
    public ResponseEntity<ApiResponse<MonthlyReviewResponse>> generateMonthlyReview(
            @AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody GenerateMonthlyReviewRequest body,
            HttpServletRequest request
    ) {
        UUID userId = AuthenticatedUser.requireUserId(jwt);
        boolean forceRefresh = Boolean.TRUE.equals(body.forceRefresh());
        MonthlyReviewResponse review = monthlyReviewService.generateReview(userId, body.yearMonth(), forceRefresh);
        return ResponseEntity.ok(ApiResponse.ok(review, request.getRequestURI()));
    }
}
