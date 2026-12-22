package com.velora.insights.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.velora.budget.dto.MonthlyBudgetProgressResponse;
import com.velora.budget.service.BudgetService;
import com.velora.insights.dto.FinancialHealthResponse;
import com.velora.insights.dto.SpendingInsightsResponse;
import com.velora.insights.dto.SpendingInsightsResponse.RecurringCommitmentSummary;
import com.velora.transaction.dto.BalanceSummaryResponse;
import com.velora.transaction.service.FinancialProfileService;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class FinancialHealthServiceTest {

    @Mock
    private SpendingInsightService spendingInsightService;
    @Mock
    private BudgetService budgetService;
    @Mock
    private FinancialProfileService financialProfileService;
    @Mock
    private UserService userService;

    @Test
    void computesTransparentIndicatorsIncludingPreviousMonthEndBalanceDelta() {
        FinancialHealthService service = new FinancialHealthService(
                spendingInsightService, budgetService, financialProfileService, userService
        );
        UUID userId = UUID.randomUUID();
        YearMonth ym = YearMonth.of(2026, 12);

        SpendingInsightsResponse spending = new SpendingInsightsResponse(
                "2026-12", "MONTH_TO_DATE", "MTD comparison", "INR",
                new BigDecimal("50000.00"), new BigDecimal("50000.00"), BigDecimal.ZERO, BigDecimal.ZERO,
                new BigDecimal("20000.00"), new BigDecimal("25000.00"),
                new BigDecimal("-5000.00"), new BigDecimal("-20.00"),
                new BigDecimal("30000.00"), new BigDecimal("25000.00"),
                new BigDecimal("5000.00"), new BigDecimal("60.00"),
                new RecurringCommitmentSummary(
                        new BigDecimal("50000.00"), new BigDecimal("10000.00"),
                        new BigDecimal("2000.00"), new BigDecimal("12000.00"),
                        new BigDecimal("24.00"), 1, 1, 1
                ),
                List.of(), List.of(), List.of(), true
        );

        when(budgetService.getMonthlyBudgetProgress(userId, "2026-12"))
                .thenReturn(new MonthlyBudgetProgressResponse(
                        UUID.randomUUID(), "2026-12", true, true,
                        new BigDecimal("30000.00"), new BigDecimal("20000.00"),
                        new BigDecimal("10000.00"), BigDecimal.ZERO,
                        new BigDecimal("66.67"), "NORMAL", "INR"
                ));
        when(financialProfileService.getBalanceSummary(userId))
                .thenReturn(new BalanceSummaryResponse(
                        true, new BigDecimal("10000.00"), LocalDate.of(2026, 10, 1),
                        new BigDecimal("100000.00"), new BigDecimal("60000.00"),
                        new BigDecimal("50000.00"), 10L, "INR", BalanceSummaryResponse.DEFAULT_DISCLAIMER
                ));
        when(financialProfileService.computeTrackedBalanceAsOf(userId, LocalDate.of(2026, 11, 30)))
                .thenReturn(Optional.of(new BigDecimal("42000.00")));

        FinancialHealthResponse health = service.buildFromSpending(userId, ym, "INR", spending);

        assertThat(health.savingsRate().available()).isTrue();
        assertThat(health.savingsRate().status()).isEqualTo("GOOD");
        assertThat(health.budgetUtilization().valueDisplay()).isEqualTo("66.7%");
        assertThat(health.recurringCommitments().valueDisplay()).isEqualTo("24%");
        assertThat(health.balanceDelta()).isEqualByComparingTo("8000.00");
        assertThat(health.balanceComparison().status()).isEqualTo("GOOD");
    }
}
