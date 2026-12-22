package com.velora.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.velora.ai.config.AiProperties;
import com.velora.ai.dto.AiDtos.MonthlyReviewResponse;
import com.velora.ai.entity.AiMonthlyReview;
import com.velora.ai.provider.AiProvider;
import com.velora.ai.provider.AiProvider.AiGenerationResult;
import com.velora.ai.repository.AiMonthlyReviewRepository;
import com.velora.budget.dto.MonthlyBudgetProgressResponse;
import com.velora.budget.service.BudgetService;
import com.velora.insights.dto.SpendingInsightsResponse;
import com.velora.insights.dto.SpendingInsightsResponse.RecurringCommitmentSummary;
import com.velora.insights.service.SpendingInsightService;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.dto.UserProfileResponse.UserPreferencesResponse;
import com.velora.user.entity.AccountStatus;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class AiMonthlyReviewServiceTest {

    @Mock
    private AiMonthlyReviewRepository reviewRepository;
    @Mock
    private SpendingInsightService spendingInsightService;
    @Mock
    private BudgetService budgetService;
    @Mock
    private UserService userService;
    @Mock
    private AiProvider aiProvider;

    @Test
    void returnsCachedReviewWhenFingerprintMatchesAndInvalidatesWhenChanged() {
        UUID userId = UUID.randomUUID();
        AiProperties props = new AiProperties();
        AiMonthlyReviewService service = new AiMonthlyReviewService(
                reviewRepository, spendingInsightService, budgetService, userService,
                aiProvider, new AiRateLimiter(props), props, new ObjectMapper()
        );

        when(userService.getCurrentUserProfile(userId)).thenReturn(new UserProfileResponse(
                userId, "Aarav", "a@b.com", AccountStatus.ACTIVE,
                new UserPreferencesResponse("INR", "Asia/Kolkata"), Instant.now(), Instant.now()
        ));
        when(budgetService.parseYearMonth("2026-11")).thenReturn(YearMonth.of(2026, 11));
        when(spendingInsightService.computeSpendingInsights(any(), any(), any(), any()))
                .thenReturn(new SpendingInsightsResponse(
                        "2026-11", "FULL_MONTH", "Nov vs Oct", "INR",
                        new BigDecimal("50000.00"), new BigDecimal("50000.00"), BigDecimal.ZERO, BigDecimal.ZERO,
                        new BigDecimal("20000.00"), new BigDecimal("22000.00"),
                        new BigDecimal("-2000.00"), new BigDecimal("-9.09"),
                        new BigDecimal("30000.00"), new BigDecimal("28000.00"),
                        new BigDecimal("2000.00"), new BigDecimal("60.00"),
                        new RecurringCommitmentSummary(
                                new BigDecimal("50000.00"), BigDecimal.ZERO, BigDecimal.ZERO,
                                BigDecimal.ZERO, BigDecimal.ZERO, 1, 0, 0),
                        List.of(), List.of(), List.of(), true
                ));
        when(budgetService.getMonthlyBudgetProgress(userId, "2026-11"))
                .thenReturn(new MonthlyBudgetProgressResponse(
                        null, "2026-11", false, false, BigDecimal.ZERO, new BigDecimal("20000.00"),
                        BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, "UNCONFIGURED", "INR"));
        when(reviewRepository.findByUserIdAndYearMonth(userId, "2026-11")).thenReturn(Optional.empty());
        when(aiProvider.isAvailable()).thenReturn(true);
        when(aiProvider.generate(any())).thenReturn(new AiGenerationResult("Overview\nStrong month.", "gemini", "gemini-2.5-flash"));
        when(reviewRepository.saveAndFlush(any(AiMonthlyReview.class))).thenAnswer(inv -> inv.getArgument(0));

        MonthlyReviewResponse generated = service.generateReview(userId, "2026-11", false);
        assertThat(generated.cached()).isFalse();
        assertThat(generated.aiNarrativeAvailable()).isTrue();
        assertThat(generated.providerUsed()).isEqualTo("gemini:gemini-2.5-flash");

        // Stale fingerprint -> cached lookup returns empty
        AiMonthlyReview stale = new AiMonthlyReview(userId, "2026-11", "stale-hash", "{}", "Old text", "gemini:gemini-2.5-flash");
        when(reviewRepository.findByUserIdAndYearMonth(userId, "2026-11")).thenReturn(Optional.of(stale));
        assertThat(service.getCachedReview(userId, "2026-11")).isEmpty();
    }

    @Test
    void fallsBackToDeterministicSummaryWhenAiUnavailable() {
        UUID userId = UUID.randomUUID();
        AiProperties props = new AiProperties();
        AiMonthlyReviewService service = new AiMonthlyReviewService(
                reviewRepository, spendingInsightService, budgetService, userService,
                aiProvider, new AiRateLimiter(props), props, new ObjectMapper()
        );

        when(userService.getCurrentUserProfile(userId)).thenReturn(new UserProfileResponse(
                userId, "Aarav", "a@b.com", AccountStatus.ACTIVE,
                new UserPreferencesResponse("INR", "Asia/Kolkata"), Instant.now(), Instant.now()
        ));
        when(budgetService.parseYearMonth("2026-11")).thenReturn(YearMonth.of(2026, 11));
        when(spendingInsightService.computeSpendingInsights(any(), any(), any(), any()))
                .thenReturn(new SpendingInsightsResponse(
                        "2026-11", "FULL_MONTH", "Nov", "INR",
                        new BigDecimal("40000.00"), BigDecimal.ZERO, BigDecimal.ZERO, null,
                        new BigDecimal("10000.00"), BigDecimal.ZERO, BigDecimal.ZERO, null,
                        new BigDecimal("30000.00"), BigDecimal.ZERO, BigDecimal.ZERO, new BigDecimal("75.00"),
                        new RecurringCommitmentSummary(
                                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, null, 0, 0, 0),
                        List.of(), List.of(), List.of(), false
                ));
        when(budgetService.getMonthlyBudgetProgress(userId, "2026-11"))
                .thenReturn(new MonthlyBudgetProgressResponse(
                        null, "2026-11", false, false, BigDecimal.ZERO, new BigDecimal("10000.00"),
                        BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, "UNCONFIGURED", "INR"));
        when(reviewRepository.findByUserIdAndYearMonth(userId, "2026-11")).thenReturn(Optional.empty());
        when(aiProvider.isAvailable()).thenReturn(false);
        when(reviewRepository.saveAndFlush(any(AiMonthlyReview.class))).thenAnswer(inv -> inv.getArgument(0));

        MonthlyReviewResponse response = service.generateReview(userId, "2026-11", false);
        assertThat(response.aiNarrativeAvailable()).isFalse();
        assertThat(response.providerUsed()).isEqualTo("deterministic");
        assertThat(response.narrative()).contains("VELORA_AI_API_KEY");
        verify(aiProvider, never()).generate(any());
    }
}
