package com.velora.insights.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.velora.budget.dto.CategoryBudgetProgressResponse;
import com.velora.budget.dto.MonthlyBudgetProgressResponse;
import com.velora.budget.service.BudgetService;
import com.velora.insights.config.InsightsProperties;
import com.velora.insights.dto.SpendingInsightsResponse;
import com.velora.notification.entity.NotificationSeverity;
import com.velora.notification.entity.NotificationType;
import com.velora.notification.service.NotificationService;
import com.velora.recurring.dto.UpcomingRecurringResponse;
import com.velora.recurring.dto.UpcomingRecurringResponse.UpcomingItem;
import com.velora.recurring.entity.RecurringSourceType;
import com.velora.recurring.repository.RecurringOccurrenceRepository;
import com.velora.recurring.service.RecurringScheduleService;
import com.velora.transaction.dto.BalanceSummaryResponse;
import com.velora.transaction.entity.FinancialProfile;
import com.velora.transaction.entity.PaymentMethod;
import com.velora.transaction.service.FinancialProfileService;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class BudgetAlertServiceTest {

    @Mock
    private BudgetService budgetService;
    @Mock
    private FinancialProfileService financialProfileService;
    @Mock
    private UnusualSpendingDetectionService unusualSpendingDetectionService;
    @Mock
    private SpendingInsightService spendingInsightService;
    @Mock
    private RecurringScheduleService recurringScheduleService;
    @Mock
    private RecurringOccurrenceRepository occurrenceRepository;
    @Mock
    private NotificationService notificationService;
    @Mock
    private UserService userService;

    private BudgetAlertService service;

    @BeforeEach
    void setUp() {
        service = new BudgetAlertService(
                budgetService,
                financialProfileService,
                unusualSpendingDetectionService,
                spendingInsightService,
                recurringScheduleService,
                occurrenceRepository,
                notificationService,
                userService,
                new InsightsProperties()
        );
    }

    @Test
    void triggersMonthly80WarningProjectedOverspendCategoryExceededLowBalanceAndUpcomingReminder() {
        UUID userId = UUID.randomUUID();
        UUID budgetId = UUID.randomUUID();
        UUID foodCatId = UUID.randomUUID();
        UUID scheduleId = UUID.randomUUID();
        LocalDate today = LocalDate.of(2026, 12, 10);

        when(budgetService.getMonthlyBudgetProgress(userId, "2026-12"))
                .thenReturn(new MonthlyBudgetProgressResponse(
                        budgetId, "2026-12", true, true,
                        new BigDecimal("10000.00"), new BigDecimal("8200.00"),
                        new BigDecimal("1800.00"), BigDecimal.ZERO,
                        new BigDecimal("82.00"), "WARNING", "INR"
                ));
        when(budgetService.listCategoryBudgetProgress(userId, "2026-12"))
                .thenReturn(List.of(new CategoryBudgetProgressResponse(
                        UUID.randomUUID(), "2026-12", foodCatId, "Food & Dining",
                        new BigDecimal("3000.00"), new BigDecimal("3450.00"),
                        new BigDecimal("-450.00"), new BigDecimal("450.00"),
                        new BigDecimal("115.00"), "EXCEEDED"
                )));
        when(unusualSpendingDetectionService.detectForMonth(eq(userId), any(), eq(today), eq("INR")))
                .thenReturn(List.of());

        FinancialProfile profile = new FinancialProfile(userId, new BigDecimal("20000.00"), LocalDate.of(2026, 12, 1));
        profile.setLowBalanceThreshold(new BigDecimal("5000.00"));
        when(financialProfileService.findProfileEntity(userId)).thenReturn(Optional.of(profile));
        when(financialProfileService.getBalanceSummary(userId)).thenReturn(new BalanceSummaryResponse(
                true, new BigDecimal("20000.00"), LocalDate.of(2026, 12, 1),
                BigDecimal.ZERO, new BigDecimal("17000.00"), new BigDecimal("3000.00"),
                5L, "INR", BalanceSummaryResponse.DEFAULT_DISCLAIMER
        ));

        when(recurringScheduleService.getUpcomingOverview(userId, 3))
                .thenReturn(new UpcomingRecurringResponse(
                        today, "Asia/Kolkata", "INR",
                        List.of(),
                        List.of(new UpcomingItem(
                                scheduleId, RecurringSourceType.EMI, "Car EMI", "HDFC",
                                "Bills & Utilities", PaymentMethod.BANK_TRANSFER,
                                new BigDecimal("9000.00"), LocalDate.of(2026, 12, 12)
                        )),
                        BigDecimal.ZERO, new BigDecimal("9000.00"),
                        UpcomingRecurringResponse.EXPECTED_DISCLAIMER
                ));
        when(occurrenceRepository.existsBySourceTypeAndScheduleIdAndOccurrenceDate(
                RecurringSourceType.EMI, scheduleId, LocalDate.of(2026, 12, 12))).thenReturn(false);

        when(notificationService.createIfAbsent(any(), any(), any(), any(), any(), any(), any(), any()))
                .thenReturn(true);

        when(spendingInsightService.computeSpendingInsights(eq(userId), any(), eq(today), eq("INR")))
                .thenReturn(new SpendingInsightsResponse(
                        "2026-12", "MONTH_TO_DATE", "MTD", "INR",
                        BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, null,
                        new BigDecimal("8200.00"), BigDecimal.ZERO, BigDecimal.ZERO, null,
                        BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, null,
                        new SpendingInsightsResponse.RecurringCommitmentSummary(
                                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, null, 0, 0, 0),
                        List.of(), List.of(), List.of(), false
                ));

        int created = service.evaluateForUser(userId, today, "INR");

        assertThat(created).isEqualTo(5);
        verify(notificationService).createIfAbsent(
                eq(userId), eq(NotificationType.BUDGET_WARNING), any(), any(),
                eq(NotificationSeverity.WARNING), any(), any(), eq("budget:monthly:2026-12:80"));
        verify(notificationService).createIfAbsent(
                eq(userId), eq(NotificationType.PROJECTED_OVERSPENDING), any(), any(),
                eq(NotificationSeverity.WARNING), any(), any(), eq("budget:monthly:2026-12:projected_over"));
        verify(notificationService).createIfAbsent(
                eq(userId), eq(NotificationType.BUDGET_EXCEEDED), any(), any(),
                eq(NotificationSeverity.CRITICAL), any(), any(), eq("budget:cat:" + foodCatId + ":2026-12:100"));
        verify(notificationService).createIfAbsent(
                eq(userId), eq(NotificationType.LOW_BALANCE), any(), any(),
                eq(NotificationSeverity.WARNING), any(), any(), eq("low_balance:2026-12:5000.00"));
        verify(notificationService).createIfAbsent(
                eq(userId), eq(NotificationType.UPCOMING_EMI), any(), any(),
                eq(NotificationSeverity.INFO), any(), any(), eq("upcoming:EMI:" + scheduleId + ":2026-12-12"));
    }

    @Test
    void doesNotEmitLowBalanceAlertWhenThresholdNotConfigured() {
        UUID userId = UUID.randomUUID();
        LocalDate today = LocalDate.of(2026, 12, 3);

        when(budgetService.getMonthlyBudgetProgress(userId, "2026-12"))
                .thenReturn(new MonthlyBudgetProgressResponse(
                        null, "2026-12", false, false, BigDecimal.ZERO, BigDecimal.ZERO,
                        BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, "UNCONFIGURED", "INR"));
        when(budgetService.listCategoryBudgetProgress(userId, "2026-12")).thenReturn(List.of());
        when(unusualSpendingDetectionService.detectForMonth(eq(userId), any(), eq(today), eq("INR")))
                .thenReturn(List.of());
        when(financialProfileService.findProfileEntity(userId))
                .thenReturn(Optional.of(new FinancialProfile(userId, BigDecimal.ZERO, LocalDate.of(2026, 12, 1))));
        when(recurringScheduleService.getUpcomingOverview(userId, 3))
                .thenReturn(new UpcomingRecurringResponse(
                        today, "Asia/Kolkata", "INR", List.of(), List.of(),
                        BigDecimal.ZERO, BigDecimal.ZERO, UpcomingRecurringResponse.EXPECTED_DISCLAIMER));

        int created = service.evaluateForUser(userId, today, "INR");

        assertThat(created).isZero();
        verify(notificationService, never()).createIfAbsent(
                eq(userId), eq(NotificationType.LOW_BALANCE), any(), any(), any(), any(), any(), any());
    }
}
