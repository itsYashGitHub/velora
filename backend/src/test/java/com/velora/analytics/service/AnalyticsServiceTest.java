package com.velora.analytics.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.velora.analytics.dto.CategorySpendingResponse;
import com.velora.analytics.dto.MonthlyAnalyticsSummaryResponse;
import com.velora.analytics.dto.MonthlyComparisonResponse;
import com.velora.budget.dto.MonthlyBudgetProgressResponse;
import com.velora.budget.service.BudgetService;
import com.velora.category.entity.TransactionType;
import com.velora.category.service.CategoryService;
import com.velora.transaction.repository.CategorySpendAggregate;
import com.velora.transaction.repository.MonthlyTypeAggregate;
import com.velora.transaction.repository.TransactionRepository;
import com.velora.transaction.repository.TypeAggregate;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.dto.UserProfileResponse.UserPreferencesResponse;
import com.velora.user.entity.AccountStatus;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class AnalyticsServiceTest {

    @Mock
    private TransactionRepository transactionRepository;

    @Mock
    private CategoryService categoryService;

    @Mock
    private BudgetService budgetService;

    @Mock
    private UserService userService;

    @InjectMocks
    private AnalyticsService analyticsService;

    @Test
    void calculatesMonthlySummaryAndNetSavingsScopedToUser() {
        UUID userId = UUID.randomUUID();
        when(userService.getCurrentUserProfile(userId)).thenReturn(sampleProfile(userId));
        when(budgetService.resolveYearMonth("2026-12", "Asia/Kolkata")).thenReturn(YearMonth.of(2026, 12));
        when(transactionRepository.aggregateTotalsByTypeInDateRange(
                userId, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31)))
                .thenReturn(List.of(
                        new TypeAggregate(TransactionType.INCOME, new BigDecimal("40000.00"), 1),
                        new TypeAggregate(TransactionType.EXPENSE, new BigDecimal("15000.00"), 4)
                ));
        when(budgetService.getMonthlyBudgetProgress(userId, "2026-12"))
                .thenReturn(new MonthlyBudgetProgressResponse(
                        null, "2026-12", false, false,
                        BigDecimal.ZERO, new BigDecimal("15000.00"),
                        BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                        "UNCONFIGURED", "INR"));

        MonthlyAnalyticsSummaryResponse summary = analyticsService.getMonthlySummary(userId, "2026-12");
        assertThat(summary.totalIncome()).isEqualByComparingTo("40000.00");
        assertThat(summary.totalExpenses()).isEqualByComparingTo("15000.00");
        assertThat(summary.netSavings()).isEqualByComparingTo("25000.00");
        assertThat(summary.transactionCount()).isEqualTo(5);
    }

    @Test
    void computesCategoryPercentagesFromExpensesOnly() {
        UUID userId = UUID.randomUUID();
        UUID rentId = UUID.randomUUID();
        UUID foodId = UUID.randomUUID();

        when(userService.getCurrentUserProfile(userId)).thenReturn(sampleProfile(userId));
        when(budgetService.resolveYearMonth("2026-12", "Asia/Kolkata")).thenReturn(YearMonth.of(2026, 12));
        when(transactionRepository.aggregateTotalsByCategoryInDateRange(
                userId, TransactionType.EXPENSE, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31)))
                .thenReturn(List.of(
                        new CategorySpendAggregate(rentId, new BigDecimal("8000.00")),
                        new CategorySpendAggregate(foodId, new BigDecimal("2000.00"))
                ));
        when(categoryService.getCategoryNamesByIds(any(), any()))
                .thenReturn(Map.of(rentId, "Rent", foodId, "Food & Dining"));

        CategorySpendingResponse resp = analyticsService.getCategorySpending(userId, "2026-12");
        assertThat(resp.totalExpenses()).isEqualByComparingTo("10000.00");
        assertThat(resp.categories()).hasSize(2);
        assertThat(resp.categories().get(0).categoryName()).isEqualTo("Rent");
        assertThat(resp.categories().get(0).percentage()).isEqualByComparingTo("80.00");
        assertThat(resp.categories().get(1).percentage()).isEqualByComparingTo("20.00");
    }

    @Test
    void returnsChronologicalMonthlyComparisonWindow() {
        UUID userId = UUID.randomUUID();
        when(userService.getCurrentUserProfile(userId)).thenReturn(sampleProfile(userId));
        when(budgetService.resolveYearMonth("2026-12", "Asia/Kolkata")).thenReturn(YearMonth.of(2026, 12));
        when(transactionRepository.aggregateMonthlyTotalsInDateRange(
                userId, LocalDate.of(2026, 10, 1), LocalDate.of(2026, 12, 31)))
                .thenReturn(List.of(
                        new MonthlyTypeAggregate(2026, 12, TransactionType.INCOME, new BigDecimal("50000.00")),
                        new MonthlyTypeAggregate(2026, 12, TransactionType.EXPENSE, new BigDecimal("20000.00"))
                ));

        MonthlyComparisonResponse resp = analyticsService.getMonthlyComparison(userId, "2026-12", 3);
        assertThat(resp.months()).hasSize(3);
        assertThat(resp.months().get(0).yearMonth()).isEqualTo("2026-10");
        assertThat(resp.months().get(2).yearMonth()).isEqualTo("2026-12");
        assertThat(resp.months().get(2).netSavings()).isEqualByComparingTo("30000.00");
    }

    private UserProfileResponse sampleProfile(UUID userId) {
        Instant now = Instant.now();
        return new UserProfileResponse(
                userId, "Aarav", "aarav@example.com", AccountStatus.ACTIVE,
                new UserPreferencesResponse("INR", "Asia/Kolkata"), now, now);
    }
}
