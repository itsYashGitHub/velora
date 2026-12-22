package com.velora.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.velora.ai.dto.AiDtos.AffordabilityResponse;
import com.velora.budget.dto.MonthlyBudgetProgressResponse;
import com.velora.budget.service.BudgetService;
import com.velora.insights.dto.BalanceProjectionResponse;
import com.velora.insights.service.BalanceProjectionService;
import com.velora.transaction.dto.BalanceSummaryResponse;
import com.velora.transaction.service.FinancialProfileService;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class AffordabilityServiceTest {

    @Mock
    private FinancialProfileService financialProfileService;
    @Mock
    private BalanceProjectionService balanceProjectionService;
    @Mock
    private BudgetService budgetService;
    @Mock
    private UserService userService;

    private AffordabilityService service;
    private final YearMonth ym = YearMonth.of(2026, 12);
    private final LocalDate today = LocalDate.of(2026, 12, 15);

    @BeforeEach
    void setUp() {
        service = new AffordabilityService(financialProfileService, balanceProjectionService, budgetService, userService);
    }

    @Test
    void classifiesComfortableCautionNotRecommendedAndInsufficientData() {
        UUID userId = UUID.randomUUID();

        // 1. Comfortable
        stubState(userId, "100000.00", "25000.00", "0.00", "5000.00", "10000.00", "85000.00");
        AffordabilityResponse comfortable = service.analyze(userId, new BigDecimal("20000.00"), "Monitor", ym, today, "INR");
        assertThat(comfortable.status()).isEqualTo("COMFORTABLE");
        assertThat(comfortable.projectedMonthEndBalanceAfter()).isEqualByComparingTo("65000.00");

        // 2. Caution (exceeds remaining budget)
        stubState(userId, "100000.00", "5000.00", "0.00", "5000.00", "10000.00", "85000.00");
        AffordabilityResponse caution = service.analyze(userId, new BigDecimal("20000.00"), "Monitor", ym, today, "INR");
        assertThat(caution.status()).isEqualTo("CAUTION");
        assertThat(caution.reasons()).anyMatch(r -> r.contains("remaining monthly budget"));

        // 3. Not recommended (projected month-end goes negative)
        stubState(userId, "40000.00", null, "0.00", "15000.00", "10000.00", "15000.00");
        AffordabilityResponse notRec = service.analyze(userId, new BigDecimal("30000.00"), "Laptop", ym, today, "INR");
        assertThat(notRec.status()).isEqualTo("NOT_RECOMMENDED");
        assertThat(notRec.projectedMonthEndBalanceAfter()).isEqualByComparingTo("-15000.00");

        // 4. Insufficient data (no baseline projection history)
        stubState(userId, "40000.00", null, "0.00", "0.00", "0.00", null);
        AffordabilityResponse insufficient = service.analyze(userId, new BigDecimal("10000.00"), "Phone", ym, today, "INR");
        assertThat(insufficient.status()).isEqualTo("INSUFFICIENT_DATA");
    }

    @Test
    void returnsCautionWhenCommitmentsDependOnUnguaranteedExpectedIncome() {
        UUID userId = UUID.randomUUID();
        // Current balance 25000, buy 20000 => 5000 left, upcoming recurring = 10000, expected income = 50000
        stubState(userId, "25000.00", null, "50000.00", "10000.00", "5000.00", "60000.00");

        AffordabilityResponse res = service.analyze(userId, new BigDecimal("20000.00"), "Course", ym, today, "INR");

        assertThat(res.status()).isEqualTo("CAUTION");
        assertThat(res.reasons()).anyMatch(r -> r.contains("expected remaining income"));
    }

    private void stubState(
            UUID userId,
            String balance,
            String remainingBudget,
            String expectedIncome,
            String upcomingRecurring,
            String estVariable,
            String projectedBefore
    ) {
        when(financialProfileService.getBalanceSummary(userId)).thenReturn(new BalanceSummaryResponse(
                true, new BigDecimal(balance), LocalDate.of(2026, 10, 1),
                BigDecimal.ZERO, BigDecimal.ZERO, new BigDecimal(balance), 5L,
                "INR", BalanceSummaryResponse.DEFAULT_DISCLAIMER
        ));
        when(budgetService.getMonthlyBudgetProgress(userId, "2026-12")).thenReturn(
                remainingBudget == null
                        ? new MonthlyBudgetProgressResponse(
                                null, "2026-12", false, false, BigDecimal.ZERO, BigDecimal.ZERO,
                                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, "UNCONFIGURED", "INR")
                        : new MonthlyBudgetProgressResponse(
                                UUID.randomUUID(), "2026-12", true, true,
                                new BigDecimal("30000.00"), new BigDecimal("30000.00").subtract(new BigDecimal(remainingBudget)),
                                new BigDecimal(remainingBudget), BigDecimal.ZERO, new BigDecimal("50.00"), "NORMAL", "INR")
        );
        when(balanceProjectionService.computeProjection(userId, ym, today, "INR")).thenReturn(new BalanceProjectionResponse(
                projectedBefore == null ? "INSUFFICIENT_HISTORY" : "AVAILABLE",
                "2026-12", today, 15, 16, "INR",
                new BigDecimal(balance),
                new BigDecimal(expectedIncome),
                new BigDecimal(upcomingRecurring),
                new BigDecimal(estVariable),
                projectedBefore == null ? null : new BigDecimal(projectedBefore),
                null, 2, 10L, List.of(), List.of(),
                "Formula", BalanceProjectionResponse.DEFAULT_DISCLAIMER, "msg"
        ));
    }
}
