package com.velora.insights.service;

import com.velora.budget.dto.CategoryBudgetProgressResponse;
import com.velora.budget.dto.MonthlyBudgetProgressResponse;
import com.velora.budget.service.BudgetService;
import com.velora.insights.config.InsightsProperties;
import com.velora.insights.dto.SpendingInsightsResponse;
import com.velora.insights.dto.SpendingInsightsResponse.SpendingInsight;
import com.velora.insights.dto.SpendingInsightsResponse.UnusualSpendingObservation;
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
import com.velora.transaction.service.FinancialProfileService;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Proactive alert engine evaluating budgets, spending pace projections, unusual spending,
 * user-configured low balance thresholds, upcoming recurring reminders, and one key insight.
 * All persisted notifications use deterministic per-user deduplication keys.
 */
@Service
public class BudgetAlertService {

    private static final Logger log = LoggerFactory.getLogger(BudgetAlertService.class);

    private final BudgetService budgetService;
    private final FinancialProfileService financialProfileService;
    private final UnusualSpendingDetectionService unusualSpendingDetectionService;
    private final SpendingInsightService spendingInsightService;
    private final RecurringScheduleService recurringScheduleService;
    private final RecurringOccurrenceRepository occurrenceRepository;
    private final NotificationService notificationService;
    private final UserService userService;
    private final InsightsProperties properties;

    public BudgetAlertService(
            BudgetService budgetService,
            FinancialProfileService financialProfileService,
            UnusualSpendingDetectionService unusualSpendingDetectionService,
            SpendingInsightService spendingInsightService,
            RecurringScheduleService recurringScheduleService,
            RecurringOccurrenceRepository occurrenceRepository,
            NotificationService notificationService,
            UserService userService,
            InsightsProperties properties
    ) {
        this.budgetService = budgetService;
        this.financialProfileService = financialProfileService;
        this.unusualSpendingDetectionService = unusualSpendingDetectionService;
        this.spendingInsightService = spendingInsightService;
        this.recurringScheduleService = recurringScheduleService;
        this.occurrenceRepository = occurrenceRepository;
        this.notificationService = notificationService;
        this.userService = userService;
        this.properties = properties;
    }

    public void evaluateForUserSafely(UUID userId) {
        try {
            evaluateForUser(userId);
        } catch (Exception ex) {
            log.warn("Non-fatal alert evaluation failure for userId={}", userId, ex);
        }
    }

    public int evaluateAllActiveUsers() {
        int created = 0;
        for (UUID userId : userService.findActiveUserIds()) {
            if (userService.isDemoUserId(userId)) {
                continue;
            }
            try {
                created += evaluateForUser(userId);
            } catch (Exception ex) {
                log.warn("Alert evaluation failed for userId={}", userId, ex);
            }
        }
        return created;
    }

    public int evaluateForUser(UUID userId) {
        UserProfileResponse profile = userService.getCurrentUserProfile(userId);
        String timezone = profile.preferences().timezone();
        String currency = profile.preferences().preferredCurrency();
        LocalDate today = LocalDate.now(ZoneId.of(timezone));
        return evaluateForUser(userId, today, currency);
    }

    public int evaluateForUser(UUID userId, LocalDate today, String currency) {
        YearMonth currentMonth = YearMonth.from(today);
        int created = 0;

        created += evaluateMonthlyBudget(userId, currentMonth, today, currency);
        created += evaluateCategoryBudgets(userId, currentMonth, currency);
        created += evaluateUnusualSpending(userId, currentMonth, today, currency);
        created += evaluateLowBalance(userId, currentMonth, currency);
        created += evaluateUpcomingReminders(userId, today, currency);
        created += evaluateKeyMonthlyInsight(userId, currentMonth, today, currency);

        return created;
    }

    private int evaluateMonthlyBudget(UUID userId, YearMonth ym, LocalDate today, String currency) {
        int created = 0;
        MonthlyBudgetProgressResponse budget = budgetService.getMonthlyBudgetProgress(userId, ym.toString());
        if (!budget.configured() || !budget.enabled() || budget.budgetAmount().compareTo(BigDecimal.ZERO) <= 0) {
            return 0;
        }

        BigDecimal util = budget.utilizationPercent();
        BigDecimal warningPct = properties.getBudgetWarningPercent();
        BigDecimal exceededPct = properties.getBudgetExceededPercent();

        if (util.compareTo(exceededPct) >= 0) {
            String desc = budget.exceededAmount().compareTo(BigDecimal.ZERO) > 0
                    ? String.format(
                            "Your monthly budget for %s has been exceeded by %s (%s spent of %s).",
                            ym,
                            MoneyFormatter.format(budget.exceededAmount(), currency),
                            MoneyFormatter.format(budget.spentAmount(), currency),
                            MoneyFormatter.format(budget.budgetAmount(), currency)
                    )
                    : String.format(
                            "You have used 100%% of your %s monthly budget (%s).",
                            ym,
                            MoneyFormatter.format(budget.budgetAmount(), currency)
                    );
            if (notificationService.createIfAbsent(
                    userId,
                    NotificationType.BUDGET_EXCEEDED,
                    "Monthly budget exceeded",
                    desc,
                    NotificationSeverity.CRITICAL,
                    "MONTHLY_BUDGET",
                    budget.id(),
                    "budget:monthly:" + ym + ":100"
            )) {
                created++;
            }
            return created;
        }

        if (util.compareTo(warningPct) >= 0) {
            String desc = String.format(
                    "You have used %s of your %s monthly budget (%s of %s).",
                    MoneyFormatter.formatPercent(util),
                    ym,
                    MoneyFormatter.format(budget.spentAmount(), currency),
                    MoneyFormatter.format(budget.budgetAmount(), currency)
            );
            if (notificationService.createIfAbsent(
                    userId,
                    NotificationType.BUDGET_WARNING,
                    "Monthly budget reached 80%",
                    desc,
                    NotificationSeverity.WARNING,
                    "MONTHLY_BUDGET",
                    budget.id(),
                    "budget:monthly:" + ym + ":80"
            )) {
                created++;
            }
        }

        // Projected budget overspending (gated to avoid noisy early-month projections)
        int daysElapsed = today.getDayOfMonth();
        if (daysElapsed >= properties.getProjectionMinDaysElapsed()
                && budget.spentAmount().compareTo(BigDecimal.ZERO) > 0) {
            int totalDays = ym.lengthOfMonth();
            BigDecimal dailyPace = budget.spentAmount().divide(
                    BigDecimal.valueOf(daysElapsed), 6, RoundingMode.HALF_UP);
            BigDecimal projectedSpend = dailyPace.multiply(BigDecimal.valueOf(totalDays))
                    .setScale(2, RoundingMode.HALF_UP);
            if (projectedSpend.compareTo(budget.budgetAmount()) > 0) {
                BigDecimal projectedOver = projectedSpend.subtract(budget.budgetAmount())
                        .setScale(2, RoundingMode.HALF_UP);
                String desc = String.format(
                        "Estimate: at your current pace (%s/day over %d days), monthly spending may reach %s "
                                + "and exceed your %s budget by approximately %s.",
                        MoneyFormatter.format(dailyPace.setScale(2, RoundingMode.HALF_UP), currency),
                        daysElapsed,
                        MoneyFormatter.format(projectedSpend, currency),
                        MoneyFormatter.format(budget.budgetAmount(), currency),
                        MoneyFormatter.format(projectedOver, currency)
                );
                if (notificationService.createIfAbsent(
                        userId,
                        NotificationType.PROJECTED_OVERSPENDING,
                        "Spending faster than budgeted",
                        desc,
                        NotificationSeverity.WARNING,
                        "MONTHLY_BUDGET",
                        budget.id(),
                        "budget:monthly:" + ym + ":projected_over"
                )) {
                    created++;
                }
            }
        }

        return created;
    }

    private int evaluateCategoryBudgets(UUID userId, YearMonth ym, String currency) {
        int created = 0;
        List<CategoryBudgetProgressResponse> categoryBudgets =
                budgetService.listCategoryBudgetProgress(userId, ym.toString());
        BigDecimal warningPct = properties.getBudgetWarningPercent();
        BigDecimal exceededPct = properties.getBudgetExceededPercent();

        for (CategoryBudgetProgressResponse cb : categoryBudgets) {
            if (cb.budgetAmount().compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }
            BigDecimal util = cb.utilizationPercent();
            if (util.compareTo(exceededPct) >= 0) {
                String desc = cb.exceededAmount().compareTo(BigDecimal.ZERO) > 0
                        ? String.format(
                                "Your %s budget for %s has been exceeded by %s (%s spent of %s).",
                                cb.categoryName(),
                                ym,
                                MoneyFormatter.format(cb.exceededAmount(), currency),
                                MoneyFormatter.format(cb.spentAmount(), currency),
                                MoneyFormatter.format(cb.budgetAmount(), currency)
                        )
                        : String.format(
                                "You have used 100%% of your %s budget for %s (%s).",
                                cb.categoryName(),
                                ym,
                                MoneyFormatter.format(cb.budgetAmount(), currency)
                        );
                if (notificationService.createIfAbsent(
                        userId,
                        NotificationType.BUDGET_EXCEEDED,
                        cb.categoryName() + " budget exceeded",
                        desc,
                        NotificationSeverity.CRITICAL,
                        "CATEGORY_BUDGET",
                        cb.id(),
                        "budget:cat:" + cb.categoryId() + ":" + ym + ":100"
                )) {
                    created++;
                }
            } else if (util.compareTo(warningPct) >= 0) {
                String desc = String.format(
                        "You have used %s of your %s budget for %s (%s of %s).",
                        MoneyFormatter.formatPercent(util),
                        cb.categoryName(),
                        ym,
                        MoneyFormatter.format(cb.spentAmount(), currency),
                        MoneyFormatter.format(cb.budgetAmount(), currency)
                );
                if (notificationService.createIfAbsent(
                        userId,
                        NotificationType.BUDGET_WARNING,
                        cb.categoryName() + " budget reached 80%",
                        desc,
                        NotificationSeverity.WARNING,
                        "CATEGORY_BUDGET",
                        cb.id(),
                        "budget:cat:" + cb.categoryId() + ":" + ym + ":80"
                )) {
                    created++;
                }
            }
        }
        return created;
    }

    private int evaluateUnusualSpending(UUID userId, YearMonth ym, LocalDate today, String currency) {
        int created = 0;
        List<UnusualSpendingObservation> observations =
                unusualSpendingDetectionService.detectForMonth(userId, ym, today, currency);
        for (UnusualSpendingObservation obs : observations) {
            if (notificationService.createIfAbsent(
                    userId,
                    NotificationType.UNUSUAL_SPENDING,
                    "Unusual " + obs.categoryName() + " spending",
                    obs.explanation(),
                    NotificationSeverity.WARNING,
                    "CATEGORY",
                    obs.categoryId(),
                    "unusual:" + obs.categoryId() + ":" + obs.observedDate()
            )) {
                created++;
            }
        }
        return created;
    }

    private int evaluateLowBalance(UUID userId, YearMonth ym, String currency) {
        Optional<FinancialProfile> profileOpt = financialProfileService.findProfileEntity(userId);
        if (profileOpt.isEmpty()) {
            return 0;
        }
        FinancialProfile profile = profileOpt.get();
        BigDecimal threshold = profile.getLowBalanceThreshold();
        if (threshold == null) {
            return 0;
        }
        BalanceSummaryResponse summary = financialProfileService.getBalanceSummary(userId);
        if (!summary.configured() || summary.trackedBalance().compareTo(threshold) >= 0) {
            return 0;
        }

        String desc = String.format(
                "Your tracked balance (%s) is below your configured alert threshold (%s). "
                        + "Note: tracked balance is an estimate from recorded entries, not a live bank balance.",
                MoneyFormatter.format(summary.trackedBalance(), currency),
                MoneyFormatter.format(threshold, currency)
        );
        return notificationService.createIfAbsent(
                userId,
                NotificationType.LOW_BALANCE,
                "Tracked balance is below your threshold",
                desc,
                summary.trackedBalance().compareTo(BigDecimal.ZERO) < 0
                        ? NotificationSeverity.CRITICAL
                        : NotificationSeverity.WARNING,
                "FINANCIAL_PROFILE",
                profile.getId(),
                "low_balance:" + ym + ":" + threshold.toPlainString()
        ) ? 1 : 0;
    }

    private int evaluateUpcomingReminders(UUID userId, LocalDate today, String currency) {
        int daysAhead = Math.max(1, properties.getUpcomingReminderDaysAhead());
        UpcomingRecurringResponse upcoming = recurringScheduleService.getUpcomingOverview(userId, daysAhead);
        int created = 0;

        for (UpcomingItem item : upcoming.upcomingIncome()) {
            if (item.expectedDate().isBefore(today)
                    || occurrenceRepository.existsBySourceTypeAndScheduleIdAndOccurrenceDate(
                            RecurringSourceType.INCOME, item.scheduleId(), item.expectedDate())) {
                continue;
            }
            String desc = String.format(
                    "Expected recurring income '%s' (%s) is scheduled for %s. "
                            + "This is an expected entry, not a verified bank credit.",
                    item.name(),
                    MoneyFormatter.format(item.amount(), currency),
                    item.expectedDate()
            );
            if (notificationService.createIfAbsent(
                    userId,
                    NotificationType.UPCOMING_INCOME,
                    "Upcoming income: " + item.name(),
                    desc,
                    NotificationSeverity.INFO,
                    "RECURRING_INCOME",
                    item.scheduleId(),
                    "upcoming:INCOME:" + item.scheduleId() + ":" + item.expectedDate()
            )) {
                created++;
            }
        }

        for (UpcomingItem item : upcoming.upcomingExpenses()) {
            if (item.expectedDate().isBefore(today)
                    || occurrenceRepository.existsBySourceTypeAndScheduleIdAndOccurrenceDate(
                            item.sourceType(), item.scheduleId(), item.expectedDate())) {
                continue;
            }
            boolean isEmi = item.sourceType() == RecurringSourceType.EMI;
            NotificationType type = isEmi ? NotificationType.UPCOMING_EMI : NotificationType.UPCOMING_SUBSCRIPTION;
            String label = isEmi ? "EMI" : "subscription";
            String desc = String.format(
                    "Expected %s '%s' (%s) is due on %s. "
                            + "This is an expected entry, not a verified bank debit.",
                    label,
                    item.name(),
                    MoneyFormatter.format(item.amount(), currency),
                    item.expectedDate()
            );
            if (notificationService.createIfAbsent(
                    userId,
                    type,
                    (isEmi ? "Upcoming EMI: " : "Upcoming subscription: ") + item.name(),
                    desc,
                    NotificationSeverity.INFO,
                    isEmi ? "RECURRING_EMI" : "RECURRING_SUBSCRIPTION",
                    item.scheduleId(),
                    "upcoming:" + item.sourceType() + ":" + item.scheduleId() + ":" + item.expectedDate()
            )) {
                created++;
            }
        }

        return created;
    }

    private int evaluateKeyMonthlyInsight(UUID userId, YearMonth ym, LocalDate today, String currency) {
        if (today.getDayOfMonth() < 10) {
            return 0;
        }
        SpendingInsightsResponse spending = spendingInsightService.computeSpendingInsights(
                userId, ym, today, currency);
        if (!spending.hasSufficientHistory()) {
            return 0;
        }
        for (SpendingInsight insight : spending.insights()) {
            if ("COMPARISON".equals(insight.category()) && "WARNING".equals(insight.severity())) {
                return notificationService.createIfAbsent(
                        userId,
                        NotificationType.FINANCIAL_INSIGHT,
                        insight.title(),
                        insight.explanation(),
                        NotificationSeverity.INFO,
                        "MONTHLY_INSIGHT",
                        null,
                        "insight:" + insight.id() + ":" + ym
                ) ? 1 : 0;
            }
        }
        return 0;
    }
}
