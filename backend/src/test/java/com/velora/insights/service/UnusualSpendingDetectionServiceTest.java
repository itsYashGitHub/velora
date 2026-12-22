package com.velora.insights.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.velora.category.entity.TransactionType;
import com.velora.category.service.CategoryService;
import com.velora.insights.config.InsightsProperties;
import com.velora.insights.dto.SpendingInsightsResponse.UnusualSpendingObservation;
import com.velora.transaction.repository.DailyCategorySpendAggregate;
import com.velora.transaction.repository.MonthlyCategorySpendAggregate;
import com.velora.transaction.repository.TransactionRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class UnusualSpendingDetectionServiceTest {

    @Mock
    private TransactionRepository transactionRepository;
    @Mock
    private CategoryService categoryService;

    private UnusualSpendingDetectionService service;

    @BeforeEach
    void setUp() {
        service = new UnusualSpendingDetectionService(
                transactionRepository,
                categoryService,
                new InsightsProperties()
        );
    }

    @Test
    void detectsUnusuallyHighDailySpendWhenBaselineIsSufficient() {
        UUID userId = UUID.randomUUID();
        UUID foodId = UUID.randomUUID();
        YearMonth ym = YearMonth.of(2026, 12);
        LocalDate today = LocalDate.of(2026, 12, 15);

        // Baseline: 2 months, 4 entries, total 2000 => avg 500/entry
        when(transactionRepository.aggregateMonthlyCategoryTotalsInDateRange(
                userId, TransactionType.EXPENSE, LocalDate.of(2026, 9, 1), LocalDate.of(2026, 11, 30)))
                .thenReturn(List.of(
                        new MonthlyCategorySpendAggregate(2026, 10, foodId, new BigDecimal("1000.00"), 2),
                        new MonthlyCategorySpendAggregate(2026, 11, foodId, new BigDecimal("1000.00"), 2)
                ));
        when(transactionRepository.aggregateDailyCategoryTotalsInDateRange(
                eq(userId), eq(TransactionType.EXPENSE), any(), any()))
                .thenReturn(List.of(
                        new DailyCategorySpendAggregate(foodId, LocalDate.of(2026, 12, 14), new BigDecimal("2000.00"), 1)
                ));
        when(categoryService.getCategoryNamesByIds(eq(userId), any()))
                .thenReturn(Map.of(foodId, "Food & Dining"));

        List<UnusualSpendingObservation> results = service.detectForMonth(userId, ym, today, "INR");

        assertThat(results).hasSize(1);
        assertThat(results.get(0).observedAmount()).isEqualByComparingTo("2000.00");
        assertThat(results.get(0).historicalAverage()).isEqualByComparingTo("500.00");
        assertThat(results.get(0).ratioPercent()).isEqualByComparingTo("400.00");
    }

    @Test
    void ignoresSpikeWhenHistoricalBaselineIsInsufficient() {
        UUID userId = UUID.randomUUID();
        UUID shoppingId = UUID.randomUUID();

        // Only 1 month of history (< min 2)
        when(transactionRepository.aggregateMonthlyCategoryTotalsInDateRange(
                eq(userId), eq(TransactionType.EXPENSE), any(), any()))
                .thenReturn(List.of(
                        new MonthlyCategorySpendAggregate(2026, 11, shoppingId, new BigDecimal("500.00"), 2)
                ));
        when(transactionRepository.aggregateDailyCategoryTotalsInDateRange(
                eq(userId), eq(TransactionType.EXPENSE), any(), any()))
                .thenReturn(List.of(
                        new DailyCategorySpendAggregate(shoppingId, LocalDate.of(2026, 12, 14), new BigDecimal("5000.00"), 1)
                ));

        List<UnusualSpendingObservation> results =
                service.detectForMonth(userId, YearMonth.of(2026, 12), LocalDate.of(2026, 12, 15), "INR");

        assertThat(results).isEmpty();
    }
}
