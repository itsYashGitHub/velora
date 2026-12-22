package com.velora.insights.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.velora.budget.service.BudgetService;
import com.velora.category.entity.TransactionType;
import com.velora.category.service.CategoryService;
import com.velora.insights.config.InsightsProperties;
import com.velora.insights.dto.SpendingInsightsResponse;
import com.velora.recurring.entity.RecurrenceFrequency;
import com.velora.recurring.entity.RecurringExpenseKind;
import com.velora.recurring.entity.RecurringExpenseSchedule;
import com.velora.recurring.entity.RecurringIncomeSchedule;
import com.velora.recurring.entity.RecurringScheduleStatus;
import com.velora.recurring.repository.RecurringExpenseScheduleRepository;
import com.velora.recurring.repository.RecurringIncomeScheduleRepository;
import com.velora.transaction.entity.PaymentMethod;
import com.velora.transaction.repository.CategorySpendAggregate;
import com.velora.transaction.repository.MonthlyCategorySpendAggregate;
import com.velora.transaction.repository.TransactionRepository;
import com.velora.transaction.repository.TypeAggregate;
import com.velora.user.service.UserService;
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
class SpendingInsightServiceTest {

    @Mock
    private TransactionRepository transactionRepository;
    @Mock
    private CategoryService categoryService;
    @Mock
    private BudgetService budgetService;
    @Mock
    private RecurringIncomeScheduleRepository recurringIncomeRepository;
    @Mock
    private RecurringExpenseScheduleRepository recurringExpenseRepository;
    @Mock
    private UnusualSpendingDetectionService unusualSpendingDetectionService;
    @Mock
    private UserService userService;

    private SpendingInsightService service;

    @BeforeEach
    void setUp() {
        service = new SpendingInsightService(
                transactionRepository,
                categoryService,
                budgetService,
                recurringIncomeRepository,
                recurringExpenseRepository,
                unusualSpendingDetectionService,
                userService,
                new InsightsProperties()
        );
    }

    @Test
    void usesMonthToDateAlignedWindowForCurrentMonthAndComputesDeltasAndRecurringShare() {
        UUID userId = UUID.randomUUID();
        UUID foodId = UUID.randomUUID();
        UUID shoppingId = UUID.randomUUID();
        YearMonth target = YearMonth.of(2026, 12);
        LocalDate today = LocalDate.of(2026, 12, 10);

        when(transactionRepository.aggregateTotalsByTypeInDateRange(
                userId, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 10)))
                .thenReturn(List.of(
                        new TypeAggregate(TransactionType.INCOME, new BigDecimal("50000.00"), 1),
                        new TypeAggregate(TransactionType.EXPENSE, new BigDecimal("12000.00"), 4)
                ));
        when(transactionRepository.aggregateTotalsByTypeInDateRange(
                userId, LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 10)))
                .thenReturn(List.of(
                        new TypeAggregate(TransactionType.INCOME, new BigDecimal("50000.00"), 1),
                        new TypeAggregate(TransactionType.EXPENSE, new BigDecimal("10000.00"), 3)
                ));

        when(transactionRepository.aggregateTotalsByCategoryInDateRange(
                userId, TransactionType.EXPENSE, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 10)))
                .thenReturn(List.of(
                        new CategorySpendAggregate(foodId, new BigDecimal("8000.00")),
                        new CategorySpendAggregate(shoppingId, new BigDecimal("4000.00"))
                ));
        when(transactionRepository.aggregateTotalsByCategoryInDateRange(
                userId, TransactionType.EXPENSE, LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 10)))
                .thenReturn(List.of(
                        new CategorySpendAggregate(foodId, new BigDecimal("5000.00")),
                        new CategorySpendAggregate(shoppingId, new BigDecimal("5000.00"))
                ));
        when(transactionRepository.aggregateMonthlyCategoryTotalsInDateRange(
                eq(userId), eq(TransactionType.EXPENSE), any(), any()))
                .thenReturn(List.of(
                        new MonthlyCategorySpendAggregate(2026, 11, foodId, new BigDecimal("10000.00"), 4)
                ));
        when(categoryService.getCategoryNamesByIds(eq(userId), any()))
                .thenReturn(Map.of(foodId, "Food & Dining", shoppingId, "Shopping"));

        when(recurringIncomeRepository.findByUserIdAndStatus(userId, RecurringScheduleStatus.ACTIVE))
                .thenReturn(List.of(new RecurringIncomeSchedule(
                        userId, "Salary", new BigDecimal("40000.00"), UUID.randomUUID(),
                        1, PaymentMethod.BANK_TRANSFER, LocalDate.of(2026, 1, 1), null
                )));
        when(recurringExpenseRepository.findByUserIdAndStatus(userId, RecurringScheduleStatus.ACTIVE))
                .thenReturn(List.of(
                        new RecurringExpenseSchedule(
                                userId, RecurringExpenseKind.EMI, "Car Loan", "HDFC",
                                new BigDecimal("10000.00"), UUID.randomUUID(), RecurrenceFrequency.MONTHLY,
                                5, null, PaymentMethod.BANK_TRANSFER, LocalDate.of(2026, 1, 1), null, 36
                        ),
                        new RecurringExpenseSchedule(
                                userId, RecurringExpenseKind.SUBSCRIPTION, "Cloud", "Google",
                                new BigDecimal("1200.00"), UUID.randomUUID(), RecurrenceFrequency.YEARLY,
                                10, 6, PaymentMethod.CREDIT_CARD, LocalDate.of(2026, 1, 1), null, null
                        )
                ));
        when(unusualSpendingDetectionService.detectForMonth(userId, target, today, "INR"))
                .thenReturn(List.of());

        SpendingInsightsResponse response = service.computeSpendingInsights(userId, target, today, "INR");

        assertThat(response.comparisonMode()).isEqualTo("MONTH_TO_DATE");
        assertThat(response.comparisonLabel()).contains("days 1–10");
        assertThat(response.expenseDeltaAmount()).isEqualByComparingTo("2000.00");
        assertThat(response.expenseDeltaPercent()).isEqualByComparingTo("20.00");
        assertThat(response.savingsRatePercent()).isEqualByComparingTo("76.00");
        assertThat(response.hasSufficientHistory()).isTrue();

        // EMI 10000 + yearly sub (1200/12 = 100) = 10100 / 40000 = 25.25%
        assertThat(response.recurringSummary().monthlyEmiTotal()).isEqualByComparingTo("10000.00");
        assertThat(response.recurringSummary().monthlySubscriptionTotal()).isEqualByComparingTo("100.00");
        assertThat(response.recurringSummary().commitmentsPercentOfIncome()).isEqualByComparingTo("25.25");
        assertThat(response.insights()).extracting(SpendingInsightsResponse.SpendingInsight::id)
                .doesNotHaveDuplicates();
    }

    @Test
    void handlesZeroIncomeAndZeroPreviousSpendingWithoutDividingByZero() {
        UUID userId = UUID.randomUUID();
        YearMonth target = YearMonth.of(2026, 10);
        LocalDate today = LocalDate.of(2026, 12, 10);

        when(transactionRepository.aggregateTotalsByTypeInDateRange(eq(userId), any(), any()))
                .thenReturn(List.of(new TypeAggregate(TransactionType.EXPENSE, new BigDecimal("1500.00"), 1)))
                .thenReturn(List.of());
        when(transactionRepository.aggregateTotalsByCategoryInDateRange(eq(userId), eq(TransactionType.EXPENSE), any(), any()))
                .thenReturn(List.of());
        when(transactionRepository.aggregateMonthlyCategoryTotalsInDateRange(eq(userId), eq(TransactionType.EXPENSE), any(), any()))
                .thenReturn(List.of());
        when(recurringIncomeRepository.findByUserIdAndStatus(userId, RecurringScheduleStatus.ACTIVE))
                .thenReturn(List.of());
        when(recurringExpenseRepository.findByUserIdAndStatus(userId, RecurringScheduleStatus.ACTIVE))
                .thenReturn(List.of());
        when(unusualSpendingDetectionService.detectForMonth(userId, target, today, "INR"))
                .thenReturn(List.of());

        SpendingInsightsResponse response = service.computeSpendingInsights(userId, target, today, "INR");

        assertThat(response.comparisonMode()).isEqualTo("FULL_MONTH");
        assertThat(response.savingsRatePercent()).isNull();
        assertThat(response.expenseDeltaPercent()).isNull();
        assertThat(response.hasSufficientHistory()).isFalse();
        assertThat(response.recurringSummary().commitmentsPercentOfIncome()).isNull();
    }
}
