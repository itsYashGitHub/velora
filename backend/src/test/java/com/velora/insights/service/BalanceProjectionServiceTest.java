package com.velora.insights.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.velora.budget.service.BudgetService;
import com.velora.category.entity.TransactionType;
import com.velora.insights.config.InsightsProperties;
import com.velora.insights.dto.BalanceProjectionResponse;
import com.velora.recurring.entity.RecurrenceFrequency;
import com.velora.recurring.entity.RecurringExpenseKind;
import com.velora.recurring.entity.RecurringExpenseSchedule;
import com.velora.recurring.entity.RecurringIncomeSchedule;
import com.velora.recurring.entity.RecurringScheduleStatus;
import com.velora.recurring.entity.RecurringSourceType;
import com.velora.recurring.repository.RecurringExpenseScheduleRepository;
import com.velora.recurring.repository.RecurringIncomeScheduleRepository;
import com.velora.recurring.repository.RecurringOccurrenceRepository;
import com.velora.transaction.dto.BalanceSummaryResponse;
import com.velora.transaction.entity.PaymentMethod;
import com.velora.transaction.repository.MonthlyTypeAggregate;
import com.velora.transaction.repository.TransactionRepository;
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
class BalanceProjectionServiceTest {

    @Mock
    private FinancialProfileService financialProfileService;
    @Mock
    private TransactionRepository transactionRepository;
    @Mock
    private RecurringIncomeScheduleRepository recurringIncomeRepository;
    @Mock
    private RecurringExpenseScheduleRepository recurringExpenseRepository;
    @Mock
    private RecurringOccurrenceRepository occurrenceRepository;
    @Mock
    private BudgetService budgetService;
    @Mock
    private UserService userService;

    private BalanceProjectionService service;

    @BeforeEach
    void setUp() {
        service = new BalanceProjectionService(
                financialProfileService,
                transactionRepository,
                recurringIncomeRepository,
                recurringExpenseRepository,
                occurrenceRepository,
                budgetService,
                userService,
                new InsightsProperties()
        );
    }

    @Test
    void computesTransparentMonthEndProjectionAndSkipsAlreadyGeneratedOccurrences() {
        UUID userId = UUID.randomUUID();
        YearMonth ym = YearMonth.of(2026, 12);
        LocalDate today = LocalDate.of(2026, 12, 16); // 15 days remaining

        when(financialProfileService.getBalanceSummary(userId)).thenReturn(new BalanceSummaryResponse(
                true, new BigDecimal("20000.00"), LocalDate.of(2026, 10, 1),
                new BigDecimal("40000.00"), new BigDecimal("30000.00"),
                new BigDecimal("30000.00"), 10L, "INR", BalanceSummaryResponse.DEFAULT_DISCLAIMER
        ));

        RecurringIncomeSchedule salary = new RecurringIncomeSchedule(
                userId, "Salary", new BigDecimal("40000.00"), UUID.randomUUID(),
                25, PaymentMethod.BANK_TRANSFER, LocalDate.of(2026, 10, 1), null
        );
        RecurringExpenseSchedule emi = new RecurringExpenseSchedule(
                userId, RecurringExpenseKind.EMI, "Laptop EMI", "Bank",
                new BigDecimal("8000.00"), UUID.randomUUID(), RecurrenceFrequency.MONTHLY,
                20, null, PaymentMethod.BANK_TRANSFER, LocalDate.of(2026, 10, 1), null, 12
        );
        RecurringExpenseSchedule alreadyPaidSub = new RecurringExpenseSchedule(
                userId, RecurringExpenseKind.SUBSCRIPTION, "Music", "Spotify",
                new BigDecimal("199.00"), UUID.randomUUID(), RecurrenceFrequency.MONTHLY,
                16, null, PaymentMethod.UPI, LocalDate.of(2026, 10, 1), null, null
        );

        when(recurringIncomeRepository.findByUserIdAndStatus(userId, RecurringScheduleStatus.ACTIVE))
                .thenReturn(List.of(salary));
        when(recurringExpenseRepository.findByUserIdAndStatus(userId, RecurringScheduleStatus.ACTIVE))
                .thenReturn(List.of(emi, alreadyPaidSub));

        // Mark today's subscription occurrence as already generated => must NOT double-count
        when(occurrenceRepository.existsBySourceTypeAndScheduleIdAndOccurrenceDate(
                RecurringSourceType.INCOME, salary.getId(), LocalDate.of(2026, 12, 25))).thenReturn(false);
        when(occurrenceRepository.existsBySourceTypeAndScheduleIdAndOccurrenceDate(
                RecurringSourceType.EMI, emi.getId(), LocalDate.of(2026, 12, 20))).thenReturn(false);
        when(occurrenceRepository.existsBySourceTypeAndScheduleIdAndOccurrenceDate(
                RecurringSourceType.SUBSCRIPTION, alreadyPaidSub.getId(), LocalDate.of(2026, 12, 16))).thenReturn(true);
        when(occurrenceRepository.countBySourceTypeAndScheduleId(any(), any())).thenReturn(2);

        // Baseline: November (30 days) non-recurring variable spend = 15,000 => 500/day => 15 * 500 = 7,500
        when(transactionRepository.aggregateNonRecurringMonthlyExpenses(
                eq(userId), any(), any()))
                .thenReturn(List.of(new MonthlyTypeAggregate(2026, 11, TransactionType.EXPENSE, new BigDecimal("15000.00"))));
        when(transactionRepository.countNonRecurringExpensesInDateRange(eq(userId), any(), any()))
                .thenReturn(6L);

        BalanceProjectionResponse projection = service.computeProjection(userId, ym, today, "INR");

        assertThat(projection.status()).isEqualTo("AVAILABLE");
        assertThat(projection.daysRemaining()).isEqualTo(15);
        assertThat(projection.expectedRemainingIncome()).isEqualByComparingTo("40000.00");
        assertThat(projection.expectedRemainingRecurringExpenses()).isEqualByComparingTo("8000.00");
        assertThat(projection.dailyVariableEstimate()).isEqualByComparingTo("500.00");
        assertThat(projection.estimatedRemainingVariableExpenses()).isEqualByComparingTo("7500.00");
        // 30000 + 40000 - 8000 - 7500 = 54500.00
        assertThat(projection.projectedMonthEndBalance()).isEqualByComparingTo("54500.00");
    }

    @Test
    void reportsInsufficientHistoryWhenNoPriorBaselineExists() {
        UUID userId = UUID.randomUUID();
        when(financialProfileService.getBalanceSummary(userId)).thenReturn(new BalanceSummaryResponse(
                true, new BigDecimal("10000.00"), LocalDate.of(2026, 12, 1),
                BigDecimal.ZERO, BigDecimal.ZERO, new BigDecimal("10000.00"), 0L,
                "INR", BalanceSummaryResponse.DEFAULT_DISCLAIMER
        ));
        when(recurringIncomeRepository.findByUserIdAndStatus(userId, RecurringScheduleStatus.ACTIVE))
                .thenReturn(List.of());
        when(recurringExpenseRepository.findByUserIdAndStatus(userId, RecurringScheduleStatus.ACTIVE))
                .thenReturn(List.of());
        when(transactionRepository.aggregateNonRecurringMonthlyExpenses(eq(userId), any(), any()))
                .thenReturn(List.of());
        when(transactionRepository.countNonRecurringExpensesInDateRange(eq(userId), any(), any()))
                .thenReturn(0L);

        BalanceProjectionResponse projection = service.computeProjection(
                userId, YearMonth.of(2026, 12), LocalDate.of(2026, 12, 10), "INR");

        assertThat(projection.status()).isEqualTo("INSUFFICIENT_HISTORY");
        assertThat(projection.projectedMonthEndBalance()).isNull();
        assertThat(projection.message()).contains("Not enough spending history");
    }
}
