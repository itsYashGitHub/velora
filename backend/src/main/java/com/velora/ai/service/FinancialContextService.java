package com.velora.ai.service;

import com.velora.ai.dto.AiDtos.AffordabilityResponse;
import com.velora.budget.dto.CategoryBudgetProgressResponse;
import com.velora.budget.dto.MonthlyBudgetProgressResponse;
import com.velora.budget.service.BudgetService;
import com.velora.insights.dto.BalanceProjectionResponse;
import com.velora.insights.dto.FinancialHealthResponse;
import com.velora.insights.dto.SpendingInsightsResponse;
import com.velora.insights.dto.SpendingInsightsResponse.CategoryComparisonItem;
import com.velora.insights.dto.SpendingInsightsResponse.SpendingInsight;
import com.velora.insights.dto.SpendingInsightsResponse.UnusualSpendingObservation;
import com.velora.insights.service.BalanceProjectionService;
import com.velora.insights.service.FinancialHealthService;
import com.velora.insights.service.MoneyFormatter;
import com.velora.insights.service.SpendingInsightService;
import com.velora.notification.dto.NotificationResponse;
import com.velora.notification.entity.NotificationStatus;
import com.velora.notification.service.NotificationService;
import com.velora.transaction.dto.BalanceSummaryResponse;
import com.velora.transaction.service.FinancialProfileService;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Builds minimized, aggregated financial context strictly from existing deterministic services.
 * Never includes passwords, tokens, email addresses, other users' data, or raw transaction dumps.
 */
@Service
public class FinancialContextService {

    private final UserService userService;
    private final FinancialProfileService financialProfileService;
    private final BudgetService budgetService;
    private final SpendingInsightService spendingInsightService;
    private final BalanceProjectionService balanceProjectionService;
    private final FinancialHealthService financialHealthService;
    private final NotificationService notificationService;

    public FinancialContextService(
            UserService userService,
            FinancialProfileService financialProfileService,
            BudgetService budgetService,
            SpendingInsightService spendingInsightService,
            BalanceProjectionService balanceProjectionService,
            FinancialHealthService financialHealthService,
            NotificationService notificationService
    ) {
        this.userService = userService;
        this.financialProfileService = financialProfileService;
        this.budgetService = budgetService;
        this.spendingInsightService = spendingInsightService;
        this.balanceProjectionService = balanceProjectionService;
        this.financialHealthService = financialHealthService;
        this.notificationService = notificationService;
    }

    @Transactional(readOnly = true)
    public String buildContextForQuestion(
            UUID userId,
            String question,
            AffordabilityResponse affordability
    ) {
        UserProfileResponse user = userService.getCurrentUserProfile(userId);
        String currency = user.preferences().preferredCurrency();
        String timezone = user.preferences().timezone();
        LocalDate today = LocalDate.now(ZoneId.of(timezone));
        YearMonth currentMonth = YearMonth.from(today);
        String q = question == null ? "" : question.toLowerCase(Locale.ROOT);

        boolean wantsBudget = containsAny(q, "budget", "limit", "overspend", "track", "save", "reduce", "spend", "expense", "afford", "analyz");
        boolean wantsCategories = containsAny(q, "where", "category", "food", "shop", "rent", "travel", "grocer", "transport", "entertain", "bill", "health", "most", "top", "last month", "compar", "spend", "save", "reduce", "it");
        boolean wantsRecurring = containsAny(q, "recurring", "subscri", "emi", "loan", "salary", "fixed", "bill", "commitment", "upcoming", "out of money", "afford", "spend");
        boolean wantsProjection = containsAny(q, "predict", "project", "end of", "month-end", "month end", "left", "remaining", "running out", "afford", "save next", "future");
        boolean wantsAlerts = containsAny(q, "alert", "warn", "unusual", "issue", "problem", "attention", "running out", "notif");

        // Fallback: if question is short/ambiguous follow-up, include core spending + budget + categories
        if (!wantsBudget && !wantsCategories && !wantsRecurring && !wantsProjection && !wantsAlerts) {
            wantsBudget = true;
            wantsCategories = true;
            wantsRecurring = true;
            wantsProjection = true;
        }

        BalanceSummaryResponse balance = financialProfileService.getBalanceSummary(userId);
        SpendingInsightsResponse spending = spendingInsightService.computeSpendingInsights(
                userId, currentMonth, today, currency);
        FinancialHealthResponse health = financialHealthService.buildFromSpending(
                userId, currentMonth, currency, spending);

        StringBuilder sb = new StringBuilder();
        sb.append("reporting_date: ").append(today).append(" (").append(timezone).append(")\n");
        sb.append("currency: ").append(currency).append("\n");
        sb.append("profile_configured: ").append(balance.configured()).append("\n");
        if (balance.configured()) {
            sb.append("opening_balance: ").append(MoneyFormatter.format(balance.openingBalance(), currency))
                    .append(" (from ").append(balance.openingBalanceDate()).append(")\n");
            sb.append("current_tracked_balance: ").append(MoneyFormatter.format(balance.trackedBalance(), currency))
                    .append(" [estimated, not live bank balance]\n");
        }

        sb.append("comparison_period: ").append(spending.comparisonLabel()).append("\n");
        sb.append("current_income: ").append(MoneyFormatter.format(spending.currentIncome(), currency)).append("\n");
        sb.append("current_expenses: ").append(MoneyFormatter.format(spending.currentExpenses(), currency)).append("\n");
        sb.append("previous_expenses_aligned: ").append(MoneyFormatter.format(spending.previousExpenses(), currency)).append("\n");
        sb.append("net_savings: ").append(MoneyFormatter.format(spending.currentSavings(), currency)).append("\n");
        sb.append("savings_rate: ")
                .append(spending.savingsRatePercent() != null
                        ? MoneyFormatter.formatPercent(spending.savingsRatePercent())
                        : "unavailable (no income recorded)")
                .append("\n");
        if (spending.expenseDeltaPercent() != null) {
            sb.append("expense_change_vs_prior: ")
                    .append(MoneyFormatter.formatPercent(spending.expenseDeltaPercent()))
                    .append(" (").append(MoneyFormatter.format(spending.expenseDeltaAmount(), currency)).append(")\n");
        }

        if (wantsBudget) {
            MonthlyBudgetProgressResponse mb = budgetService.getMonthlyBudgetProgress(userId, currentMonth.toString());
            if (mb.configured() && mb.enabled()) {
                sb.append("monthly_budget: ").append(MoneyFormatter.format(mb.budgetAmount(), currency))
                        .append(", spent=").append(MoneyFormatter.format(mb.spentAmount(), currency))
                        .append(", remaining=").append(MoneyFormatter.format(mb.remainingAmount(), currency))
                        .append(", utilization=").append(MoneyFormatter.formatPercent(mb.utilizationPercent()))
                        .append(", status=").append(mb.status()).append("\n");
            } else {
                sb.append("monthly_budget: not configured\n");
            }
            List<CategoryBudgetProgressResponse> catBudgets =
                    budgetService.listCategoryBudgetProgress(userId, currentMonth.toString());
            if (!catBudgets.isEmpty()) {
                sb.append("category_budgets:\n");
                for (CategoryBudgetProgressResponse cb : catBudgets.stream().limit(8).toList()) {
                    sb.append("  - ").append(cb.categoryName())
                            .append(": spent ").append(MoneyFormatter.format(cb.spentAmount(), currency))
                            .append(" of ").append(MoneyFormatter.format(cb.budgetAmount(), currency))
                            .append(" (").append(MoneyFormatter.formatPercent(cb.utilizationPercent()))
                            .append(", ").append(cb.status()).append(")\n");
                }
            }
        }

        if (wantsCategories && !spending.categoryComparisons().isEmpty()) {
            sb.append("top_spending_categories (aggregated):\n");
            for (CategoryComparisonItem c : spending.categoryComparisons().stream().limit(8).toList()) {
                sb.append("  - ").append(c.categoryName())
                        .append(": current=").append(MoneyFormatter.format(c.currentAmount(), currency))
                        .append(", prev_aligned=").append(MoneyFormatter.format(c.previousAmount(), currency))
                        .append(", share=").append(MoneyFormatter.formatPercent(c.sharePercent()));
                if (c.deltaPercent() != null) {
                    sb.append(", delta=").append(MoneyFormatter.formatPercent(c.deltaPercent()));
                }
                if (c.threeMonthAverage() != null) {
                    sb.append(", 3m_avg=").append(MoneyFormatter.format(c.threeMonthAverage(), currency));
                }
                sb.append("\n");
            }
        }

        if (wantsRecurring) {
            var r = spending.recurringSummary();
            sb.append("recurring_monthly_commitments: ")
                    .append("expected_income=").append(MoneyFormatter.format(r.monthlyRecurringIncome(), currency))
                    .append(" (").append(r.activeIncomeSchedules()).append(" active), ")
                    .append("emis=").append(MoneyFormatter.format(r.monthlyEmiTotal(), currency))
                    .append(" (").append(r.activeEmiSchedules()).append(" active), ")
                    .append("subscriptions=").append(MoneyFormatter.format(r.monthlySubscriptionTotal(), currency))
                    .append(" (").append(r.activeSubscriptionSchedules()).append(" active), ")
                    .append("total=").append(MoneyFormatter.format(r.totalMonthlyCommitments(), currency));
            if (r.commitmentsPercentOfIncome() != null) {
                sb.append(" (").append(MoneyFormatter.formatPercent(r.commitmentsPercentOfIncome()))
                        .append(" of expected recurring income)");
            }
            sb.append("\n");
        }

        if (wantsProjection) {
            BalanceProjectionResponse proj = balanceProjectionService.computeProjection(
                    userId, currentMonth, today, currency);
            sb.append("month_end_projection: status=").append(proj.status())
                    .append(", days_remaining=").append(proj.daysRemaining())
                    .append(", expected_remaining_income=")
                    .append(MoneyFormatter.format(proj.expectedRemainingIncome(), currency))
                    .append(", upcoming_recurring_expenses=")
                    .append(MoneyFormatter.format(proj.expectedRemainingRecurringExpenses(), currency));
            if (proj.projectedMonthEndBalance() != null) {
                sb.append(", est_remaining_variable=")
                        .append(MoneyFormatter.format(proj.estimatedRemainingVariableExpenses(), currency))
                        .append(", projected_month_end_balance=")
                        .append(MoneyFormatter.format(proj.projectedMonthEndBalance(), currency));
            } else {
                sb.append(", note=").append(proj.message());
            }
            sb.append("\n");
        }

        if (health.previousMonthEndBalance() != null && health.balanceDelta() != null) {
            sb.append("previous_month_end_balance: ")
                    .append(MoneyFormatter.format(health.previousMonthEndBalance(), currency))
                    .append(", balance_delta=")
                    .append(MoneyFormatter.format(health.balanceDelta(), currency)).append("\n");
        }

        if (!spending.insights().isEmpty()) {
            sb.append("existing_insights:\n");
            for (SpendingInsight i : spending.insights().stream().limit(5).toList()) {
                sb.append("  - ").append(i.title()).append(": ").append(i.explanation()).append("\n");
            }
        }

        if (!spending.unusualObservations().isEmpty()) {
            sb.append("unusual_spending:\n");
            for (UnusualSpendingObservation o : spending.unusualObservations().stream().limit(3).toList()) {
                sb.append("  - ").append(o.explanation()).append("\n");
            }
        }

        if (wantsAlerts) {
            List<NotificationResponse> unread = notificationService
                    .listNotifications(userId, NotificationStatus.UNREAD, 0, 5)
                    .items();
            if (!unread.isEmpty()) {
                sb.append("unread_alerts:\n");
                for (NotificationResponse n : unread) {
                    sb.append("  - [").append(n.severity()).append("] ")
                            .append(n.title()).append(": ").append(n.description()).append("\n");
                }
            }
        }

        if (affordability != null) {
            sb.append("deterministic_affordability_analysis:\n");
            sb.append("  purchase_amount: ").append(MoneyFormatter.format(affordability.purchaseAmount(), currency)).append("\n");
            sb.append("  status: ").append(affordability.status()).append("\n");
            sb.append("  balance_after_purchase: ").append(MoneyFormatter.format(affordability.balanceAfterPurchase(), currency)).append("\n");
            if (affordability.projectedMonthEndBalanceAfter() != null) {
                sb.append("  projected_month_end_after: ")
                        .append(MoneyFormatter.format(affordability.projectedMonthEndBalanceAfter(), currency))
                        .append("\n");
            }
            for (String reason : affordability.reasons()) {
                sb.append("  reason: ").append(reason).append("\n");
            }
        }

        // Guard against unexpected zero-byte edge case
        if (balance.configured() && spending.currentExpenses().compareTo(BigDecimal.ZERO) == 0
                && spending.currentIncome().compareTo(BigDecimal.ZERO) == 0) {
            sb.append("note: No transactions recorded in the current month yet.\n");
        }

        return sb.toString().trim();
    }

    private boolean containsAny(String haystack, String... needles) {
        for (String needle : needles) {
            if (haystack.contains(needle)) {
                return true;
            }
        }
        return false;
    }
}
