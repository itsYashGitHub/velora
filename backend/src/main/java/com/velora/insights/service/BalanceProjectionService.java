package com.velora.insights.service;

import com.velora.budget.service.BudgetService;
import com.velora.insights.config.InsightsProperties;
import com.velora.insights.dto.BalanceProjectionResponse;
import com.velora.insights.dto.BalanceProjectionResponse.ProjectionScheduleItem;
import com.velora.recurring.entity.RecurrenceFrequency;
import com.velora.recurring.entity.RecurringExpenseSchedule;
import com.velora.recurring.entity.RecurringIncomeSchedule;
import com.velora.recurring.entity.RecurringScheduleStatus;
import com.velora.recurring.entity.RecurringSourceType;
import com.velora.recurring.repository.RecurringExpenseScheduleRepository;
import com.velora.recurring.repository.RecurringIncomeScheduleRepository;
import com.velora.recurring.repository.RecurringOccurrenceRepository;
import com.velora.recurring.service.RecurringDateCalculator;
import com.velora.transaction.dto.BalanceSummaryResponse;
import com.velora.transaction.repository.MonthlyTypeAggregate;
import com.velora.transaction.repository.TransactionRepository;
import com.velora.transaction.service.FinancialProfileService;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Isolated month-end balance projection engine.
 * Formula: Current Tracked Balance + Expected Remaining Income
 *          - Expected Remaining Recurring Expenses - Estimated Remaining Variable Expenses.
 *
 * Double-counting safeguards:
 * 1. Recurring schedule occurrences that already exist in recurring_occurrences (generated or
 *    deleted by user) are excluded from remaining expected items.
 * 2. Historical daily variable spend excludes recurring transactions (recurring_source_type IS NULL).
 */
@Service
public class BalanceProjectionService {

    private static final BigDecimal ZERO_MONEY = BigDecimal.ZERO.setScale(2, RoundingMode.UNNECESSARY);

    private final FinancialProfileService financialProfileService;
    private final TransactionRepository transactionRepository;
    private final RecurringIncomeScheduleRepository recurringIncomeRepository;
    private final RecurringExpenseScheduleRepository recurringExpenseRepository;
    private final RecurringOccurrenceRepository occurrenceRepository;
    private final BudgetService budgetService;
    private final UserService userService;
    private final InsightsProperties properties;

    public BalanceProjectionService(
            FinancialProfileService financialProfileService,
            TransactionRepository transactionRepository,
            RecurringIncomeScheduleRepository recurringIncomeRepository,
            RecurringExpenseScheduleRepository recurringExpenseRepository,
            RecurringOccurrenceRepository occurrenceRepository,
            BudgetService budgetService,
            UserService userService,
            InsightsProperties properties
    ) {
        this.financialProfileService = financialProfileService;
        this.transactionRepository = transactionRepository;
        this.recurringIncomeRepository = recurringIncomeRepository;
        this.recurringExpenseRepository = recurringExpenseRepository;
        this.occurrenceRepository = occurrenceRepository;
        this.budgetService = budgetService;
        this.userService = userService;
        this.properties = properties;
    }

    @Transactional(readOnly = true)
    public BalanceProjectionResponse getBalanceProjection(UUID userId, String rawYearMonth) {
        UserProfileResponse profile = userService.getCurrentUserProfile(userId);
        String timezone = profile.preferences().timezone();
        LocalDate today = LocalDate.now(ZoneId.of(timezone));
        YearMonth targetMonth = budgetService.resolveYearMonth(rawYearMonth, timezone);
        return computeProjection(userId, targetMonth, today, profile.preferences().preferredCurrency());
    }

    @Transactional(readOnly = true)
    public BalanceProjectionResponse computeProjection(
            UUID userId,
            YearMonth targetMonth,
            LocalDate today,
            String currency
    ) {
        BalanceSummaryResponse summary = financialProfileService.getBalanceSummary(userId);
        if (!summary.configured()) {
            return new BalanceProjectionResponse(
                    "UNCONFIGURED",
                    targetMonth.toString(),
                    today,
                    0,
                    0,
                    currency,
                    ZERO_MONEY,
                    ZERO_MONEY,
                    ZERO_MONEY,
                    ZERO_MONEY,
                    null,
                    null,
                    0,
                    0L,
                    List.of(),
                    List.of(),
                    "Configure your opening balance to unlock month-end balance projections.",
                    BalanceProjectionResponse.DEFAULT_DISCLAIMER,
                    "Set up your financial profile first to generate a projected month-end balance."
            );
        }

        BigDecimal currentBalance = summary.trackedBalance().setScale(2, RoundingMode.HALF_UP);
        YearMonth currentMonth = YearMonth.from(today);

        // Past month: actual balance as of month end
        if (targetMonth.isBefore(currentMonth)) {
            LocalDate monthEnd = targetMonth.atEndOfMonth();
            BigDecimal eomBalance = financialProfileService.computeTrackedBalanceAsOf(userId, monthEnd)
                    .orElse(currentBalance);
            return new BalanceProjectionResponse(
                    "AVAILABLE",
                    targetMonth.toString(),
                    monthEnd,
                    targetMonth.lengthOfMonth(),
                    0,
                    currency,
                    eomBalance,
                    ZERO_MONEY,
                    ZERO_MONEY,
                    ZERO_MONEY,
                    eomBalance,
                    ZERO_MONEY,
                    0,
                    0L,
                    List.of(),
                    List.of(),
                    "Completed month — reflects your actual recorded tracked balance as of month end.",
                    BalanceProjectionResponse.DEFAULT_DISCLAIMER,
                    "Showing the closed month-end tracked balance."
            );
        }

        int daysElapsed = targetMonth.equals(currentMonth) ? today.getDayOfMonth() : 0;
        LocalDate projectionStart = targetMonth.equals(currentMonth) ? today : targetMonth.atDay(1);
        LocalDate monthEnd = targetMonth.atEndOfMonth();
        int daysRemaining = targetMonth.equals(currentMonth)
                ? Math.max(0, targetMonth.lengthOfMonth() - today.getDayOfMonth())
                : targetMonth.lengthOfMonth();

        // Remaining un-generated recurring income & expenses
        List<ProjectionScheduleItem> remainingIncome = collectRemainingIncome(userId, projectionStart, monthEnd);
        List<ProjectionScheduleItem> remainingExpenses = collectRemainingExpenses(userId, projectionStart, monthEnd);

        BigDecimal expectedIncome = remainingIncome.stream()
                .map(ProjectionScheduleItem::amount)
                .reduce(ZERO_MONEY, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal expectedRecurringExpenses = remainingExpenses.stream()
                .map(ProjectionScheduleItem::amount)
                .reduce(ZERO_MONEY, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        // Variable expense baseline (non-recurring expenses over up to 3 completed prior months)
        YearMonth baselineStart = currentMonth.minusMonths(properties.getProjectionMaxHistoryMonths());
        YearMonth baselineEnd = currentMonth.minusMonths(1);

        List<MonthlyTypeAggregate> monthlyNonRecurring =
                transactionRepository.aggregateNonRecurringMonthlyExpenses(
                        userId,
                        baselineStart.atDay(1),
                        baselineEnd.atEndOfMonth()
                );
        long baselineExpenseCount = transactionRepository.countNonRecurringExpensesInDateRange(
                userId,
                baselineStart.atDay(1),
                baselineEnd.atEndOfMonth()
        );

        Set<YearMonth> baselineMonths = new HashSet<>();
        BigDecimal totalBaselineVariable = ZERO_MONEY;
        for (MonthlyTypeAggregate row : monthlyNonRecurring) {
            if (row.totalAmount() != null && row.totalAmount().compareTo(BigDecimal.ZERO) > 0) {
                baselineMonths.add(YearMonth.of(row.year(), row.month()));
                totalBaselineVariable = totalBaselineVariable.add(row.totalAmount());
            }
        }

        int baselineMonthsUsed = baselineMonths.size();
        boolean hasEnoughHistory = baselineMonthsUsed >= properties.getProjectionMinBaselineMonths()
                && baselineExpenseCount >= properties.getProjectionMinBaselineTransactions();

        String methodology = "Projected Month-End Balance = Current Tracked Balance + Expected Remaining Income "
                + "− Expected Remaining Recurring Expenses − Estimated Remaining Variable Expenses "
                + "(daily average of non-recurring expenses from up to 3 completed prior months × days remaining).";

        if (!hasEnoughHistory) {
            return new BalanceProjectionResponse(
                    "INSUFFICIENT_HISTORY",
                    targetMonth.toString(),
                    today,
                    daysElapsed,
                    daysRemaining,
                    currency,
                    currentBalance,
                    expectedIncome,
                    expectedRecurringExpenses,
                    ZERO_MONEY,
                    null,
                    null,
                    baselineMonthsUsed,
                    baselineExpenseCount,
                    remainingIncome,
                    remainingExpenses,
                    methodology,
                    BalanceProjectionResponse.DEFAULT_DISCLAIMER,
                    "Not enough spending history to generate a reliable projection yet. "
                            + "Record at least " + properties.getProjectionMinBaselineTransactions()
                            + " non-recurring expense entries across a completed prior month."
            );
        }

        int totalBaselineDays = 0;
        for (YearMonth ym : baselineMonths) {
            totalBaselineDays += ym.lengthOfMonth();
        }
        BigDecimal dailyEstimatePrecise = totalBaselineVariable.divide(
                BigDecimal.valueOf(totalBaselineDays),
                6,
                RoundingMode.HALF_UP
        );
        BigDecimal dailyEstimateDisplay = dailyEstimatePrecise.setScale(2, RoundingMode.HALF_UP);
        BigDecimal estimatedRemainingVariable = dailyEstimatePrecise
                .multiply(BigDecimal.valueOf(daysRemaining))
                .setScale(2, RoundingMode.HALF_UP);

        BigDecimal projectedBalance = currentBalance
                .add(expectedIncome)
                .subtract(expectedRecurringExpenses)
                .subtract(estimatedRemainingVariable)
                .setScale(2, RoundingMode.HALF_UP);

        String message = String.format(
                "Estimated from %d completed prior month%s (%d non-recurring expense %s) at %s/day.",
                baselineMonthsUsed,
                baselineMonthsUsed == 1 ? "" : "s",
                baselineExpenseCount,
                baselineExpenseCount == 1 ? "entry" : "entries",
                MoneyFormatter.format(dailyEstimateDisplay, currency)
        );

        return new BalanceProjectionResponse(
                "AVAILABLE",
                targetMonth.toString(),
                today,
                daysElapsed,
                daysRemaining,
                currency,
                currentBalance,
                expectedIncome,
                expectedRecurringExpenses,
                estimatedRemainingVariable,
                projectedBalance,
                dailyEstimateDisplay,
                baselineMonthsUsed,
                baselineExpenseCount,
                remainingIncome,
                remainingExpenses,
                methodology,
                BalanceProjectionResponse.DEFAULT_DISCLAIMER,
                message
        );
    }

    private List<ProjectionScheduleItem> collectRemainingIncome(
            UUID userId,
            LocalDate fromDate,
            LocalDate toDate
    ) {
        List<RecurringIncomeSchedule> schedules =
                recurringIncomeRepository.findByUserIdAndStatus(userId, RecurringScheduleStatus.ACTIVE);
        List<ProjectionScheduleItem> items = new ArrayList<>();

        for (RecurringIncomeSchedule schedule : schedules) {
            LocalDate windowStart = schedule.getStartDate().isAfter(fromDate)
                    ? schedule.getStartDate()
                    : fromDate;
            LocalDate windowEnd = schedule.getEndDate() != null && schedule.getEndDate().isBefore(toDate)
                    ? schedule.getEndDate()
                    : toDate;
            if (windowEnd.isBefore(windowStart)) {
                continue;
            }

            List<LocalDate> candidateDates = RecurringDateCalculator.listScheduledOccurrencesUpTo(
                    RecurrenceFrequency.MONTHLY,
                    schedule.getExpectedDayOfMonth(),
                    null,
                    schedule.getStartDate(),
                    schedule.getEndDate(),
                    null,
                    windowEnd
            );

            for (LocalDate date : candidateDates) {
                if (date.isBefore(windowStart)) {
                    continue;
                }
                boolean alreadyProcessed = occurrenceRepository.existsBySourceTypeAndScheduleIdAndOccurrenceDate(
                        RecurringSourceType.INCOME, schedule.getId(), date);
                if (!alreadyProcessed) {
                    items.add(new ProjectionScheduleItem(
                            schedule.getId(),
                            RecurringSourceType.INCOME,
                            schedule.getName(),
                            schedule.getExpectedAmount().setScale(2, RoundingMode.HALF_UP),
                            date
                    ));
                }
            }
        }

        items.sort(Comparator.comparing(ProjectionScheduleItem::expectedDate));
        return items;
    }

    private List<ProjectionScheduleItem> collectRemainingExpenses(
            UUID userId,
            LocalDate fromDate,
            LocalDate toDate
    ) {
        List<RecurringExpenseSchedule> schedules =
                recurringExpenseRepository.findByUserIdAndStatus(userId, RecurringScheduleStatus.ACTIVE);
        List<ProjectionScheduleItem> items = new ArrayList<>();

        for (RecurringExpenseSchedule schedule : schedules) {
            RecurringSourceType sourceType = schedule.getKind().toSourceType();
            int existingCount = occurrenceRepository.countBySourceTypeAndScheduleId(sourceType, schedule.getId());
            if (schedule.getTotalInstallments() != null && existingCount >= schedule.getTotalInstallments()) {
                continue;
            }

            LocalDate windowStart = schedule.getStartDate().isAfter(fromDate)
                    ? schedule.getStartDate()
                    : fromDate;
            LocalDate windowEnd = schedule.getEndDate() != null && schedule.getEndDate().isBefore(toDate)
                    ? schedule.getEndDate()
                    : toDate;
            if (windowEnd.isBefore(windowStart)) {
                continue;
            }

            List<LocalDate> candidateDates = RecurringDateCalculator.listScheduledOccurrencesUpTo(
                    schedule.getFrequency(),
                    schedule.getExpectedDayOfMonth(),
                    schedule.getBillingMonth(),
                    schedule.getStartDate(),
                    schedule.getEndDate(),
                    schedule.getTotalInstallments(),
                    windowEnd
            );

            for (LocalDate date : candidateDates) {
                if (date.isBefore(windowStart)) {
                    continue;
                }
                boolean alreadyProcessed = occurrenceRepository.existsBySourceTypeAndScheduleIdAndOccurrenceDate(
                        sourceType, schedule.getId(), date);
                if (!alreadyProcessed) {
                    items.add(new ProjectionScheduleItem(
                            schedule.getId(),
                            sourceType,
                            schedule.getName(),
                            schedule.getAmount().setScale(2, RoundingMode.HALF_UP),
                            date
                    ));
                }
            }
        }

        items.sort(Comparator.comparing(ProjectionScheduleItem::expectedDate));
        return items;
    }
}
