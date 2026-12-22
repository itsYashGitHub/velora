package com.velora.insights.service;

import com.velora.budget.dto.MonthlyBudgetProgressResponse;
import com.velora.budget.service.BudgetService;
import com.velora.insights.dto.FinancialHealthResponse;
import com.velora.insights.dto.FinancialHealthResponse.FinancialHealthIndicator;
import com.velora.insights.dto.SpendingInsightsResponse;
import com.velora.insights.dto.SpendingInsightsResponse.RecurringCommitmentSummary;
import com.velora.transaction.dto.BalanceSummaryResponse;
import com.velora.transaction.service.FinancialProfileService;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Provides transparent, explainable financial health indicators without arbitrary numeric scores.
 */
@Service
public class FinancialHealthService {

    private final SpendingInsightService spendingInsightService;
    private final BudgetService budgetService;
    private final FinancialProfileService financialProfileService;
    private final UserService userService;

    public FinancialHealthService(
            SpendingInsightService spendingInsightService,
            BudgetService budgetService,
            FinancialProfileService financialProfileService,
            UserService userService
    ) {
        this.spendingInsightService = spendingInsightService;
        this.budgetService = budgetService;
        this.financialProfileService = financialProfileService;
        this.userService = userService;
    }

    @Transactional(readOnly = true)
    public FinancialHealthResponse getFinancialHealth(UUID userId, String rawYearMonth) {
        UserProfileResponse profile = userService.getCurrentUserProfile(userId);
        String timezone = profile.preferences().timezone();
        LocalDate today = LocalDate.now(ZoneId.of(timezone));
        YearMonth targetMonth = budgetService.resolveYearMonth(rawYearMonth, timezone);
        String currency = profile.preferences().preferredCurrency();

        SpendingInsightsResponse spending = spendingInsightService.computeSpendingInsights(
                userId, targetMonth, today, currency);
        return buildFromSpending(userId, targetMonth, currency, spending);
    }

    @Transactional(readOnly = true)
    public FinancialHealthResponse buildFromSpending(
            UUID userId,
            YearMonth targetMonth,
            String currency,
            SpendingInsightsResponse spending
    ) {
        // 1. Savings rate
        FinancialHealthIndicator savingsRate;
        if (spending.savingsRatePercent() == null) {
            savingsRate = new FinancialHealthIndicator(
                    "savingsRate",
                    "Savings rate",
                    false,
                    null,
                    null,
                    "%",
                    "NEUTRAL",
                    "No recorded income in this period, so a savings rate cannot be calculated.",
                    spending.comparisonMode().equals("MONTH_TO_DATE") ? "Month-to-date" : "Selected month"
            );
        } else {
            BigDecimal rate = spending.savingsRatePercent();
            String status = rate.compareTo(new BigDecimal("20.00")) >= 0
                    ? "GOOD"
                    : rate.compareTo(BigDecimal.ZERO) >= 0 ? "WATCH" : "CAUTION";
            savingsRate = new FinancialHealthIndicator(
                    "savingsRate",
                    "Savings rate",
                    true,
                    MoneyFormatter.formatPercent(rate),
                    rate.setScale(2, RoundingMode.HALF_UP),
                    "%",
                    status,
                    "Share of recorded income left after recorded expenses: (Income − Expenses) ÷ Income.",
                    spending.comparisonMode().equals("MONTH_TO_DATE") ? "Month-to-date" : "Selected month"
            );
        }

        // 2. Budget utilization
        MonthlyBudgetProgressResponse budget = budgetService.getMonthlyBudgetProgress(userId, targetMonth.toString());
        FinancialHealthIndicator budgetUtilization;
        if (!budget.configured() || !budget.enabled() || budget.budgetAmount().compareTo(BigDecimal.ZERO) <= 0) {
            budgetUtilization = new FinancialHealthIndicator(
                    "budgetUtilization",
                    "Budget utilization",
                    false,
                    null,
                    null,
                    "%",
                    "NEUTRAL",
                    "Set an active monthly budget to monitor spending pace against your limit.",
                    targetMonth.toString()
            );
        } else {
            BigDecimal util = budget.utilizationPercent();
            String status = util.compareTo(new BigDecimal("100.00")) >= 0
                    ? "CAUTION"
                    : util.compareTo(new BigDecimal("80.00")) >= 0 ? "WATCH" : "GOOD";
            budgetUtilization = new FinancialHealthIndicator(
                    "budgetUtilization",
                    "Budget utilization",
                    true,
                    MoneyFormatter.formatPercent(util),
                    util.setScale(2, RoundingMode.HALF_UP),
                    "%",
                    status,
                    String.format(
                            "%s spent out of your %s monthly budget.",
                            MoneyFormatter.format(budget.spentAmount(), currency),
                            MoneyFormatter.format(budget.budgetAmount(), currency)
                    ),
                    targetMonth.toString()
            );
        }

        // 3. Income vs Expenses
        BigDecimal netSavings = spending.currentSavings();
        boolean hasCashflow = spending.currentIncome().compareTo(BigDecimal.ZERO) > 0
                || spending.currentExpenses().compareTo(BigDecimal.ZERO) > 0;
        FinancialHealthIndicator incomeVsExpenses = new FinancialHealthIndicator(
                "incomeVsExpenses",
                "Income vs expenses",
                hasCashflow,
                hasCashflow ? MoneyFormatter.format(netSavings, currency) : null,
                hasCashflow ? netSavings : null,
                currency,
                !hasCashflow ? "NEUTRAL" : netSavings.compareTo(BigDecimal.ZERO) >= 0 ? "GOOD" : "CAUTION",
                hasCashflow
                        ? String.format(
                                "Income %s vs expenses %s.",
                                MoneyFormatter.format(spending.currentIncome(), currency),
                                MoneyFormatter.format(spending.currentExpenses(), currency)
                        )
                        : "Record income or expenses to compare monthly cash flow.",
                spending.comparisonMode().equals("MONTH_TO_DATE") ? "Month-to-date" : "Selected month"
        );

        // 4. Month-over-month spending change
        FinancialHealthIndicator momSpending;
        if (!spending.hasSufficientHistory() || spending.expenseDeltaPercent() == null) {
            momSpending = new FinancialHealthIndicator(
                    "momSpendingChange",
                    "Month-over-month spending",
                    false,
                    null,
                    null,
                    "%",
                    "NEUTRAL",
                    "Requires recorded expenses in the previous period to compare spending direction.",
                    spending.comparisonLabel()
            );
        } else {
            BigDecimal pct = spending.expenseDeltaPercent();
            String prefix = pct.compareTo(BigDecimal.ZERO) > 0 ? "+" : "";
            String status = pct.compareTo(new BigDecimal("15.00")) >= 0
                    ? "CAUTION"
                    : pct.compareTo(new BigDecimal("5.00")) >= 0 ? "WATCH" : "GOOD";
            momSpending = new FinancialHealthIndicator(
                    "momSpendingChange",
                    "Month-over-month spending",
                    true,
                    prefix + MoneyFormatter.formatPercent(pct),
                    pct.setScale(2, RoundingMode.HALF_UP),
                    "%",
                    status,
                    String.format(
                            "Compared against %s in the matching previous window.",
                            MoneyFormatter.format(spending.previousExpenses(), currency)
                    ),
                    spending.comparisonLabel()
            );
        }

        // 5. Recurring commitments
        RecurringCommitmentSummary rec = spending.recurringSummary();
        FinancialHealthIndicator recurringCommitments;
        if (rec.commitmentsPercentOfIncome() == null || rec.totalMonthlyCommitments().compareTo(BigDecimal.ZERO) <= 0) {
            recurringCommitments = new FinancialHealthIndicator(
                    "recurringCommitments",
                    "Recurring commitments",
                    false,
                    null,
                    null,
                    "%",
                    "NEUTRAL",
                    "Configure active recurring income and EMIs or subscriptions to measure fixed commitment load.",
                    "Active schedules"
            );
        } else {
            BigDecimal pct = rec.commitmentsPercentOfIncome();
            String status = pct.compareTo(new BigDecimal("50.00")) >= 0
                    ? "CAUTION"
                    : pct.compareTo(new BigDecimal("35.00")) >= 0 ? "WATCH" : "GOOD";
            recurringCommitments = new FinancialHealthIndicator(
                    "recurringCommitments",
                    "Recurring commitments",
                    true,
                    MoneyFormatter.formatPercent(pct),
                    pct.setScale(2, RoundingMode.HALF_UP),
                    "%",
                    status,
                    String.format(
                            "%s/mo across %d EMI and %d subscription schedule(s) against %s expected recurring income.",
                            MoneyFormatter.format(rec.totalMonthlyCommitments(), currency),
                            rec.activeEmiSchedules(),
                            rec.activeSubscriptionSchedules(),
                            MoneyFormatter.format(rec.monthlyRecurringIncome(), currency)
                    ),
                    "Active schedules"
            );
        }

        // 6. Tracked balance vs previous month-end balance
        BalanceSummaryResponse balanceSummary = financialProfileService.getBalanceSummary(userId);
        BigDecimal currentBalance = balanceSummary.trackedBalance().setScale(2, RoundingMode.HALF_UP);
        LocalDate prevMonthEnd = targetMonth.minusMonths(1).atEndOfMonth();
        Optional<BigDecimal> prevEomOpt = balanceSummary.configured()
                ? financialProfileService.computeTrackedBalanceAsOf(userId, prevMonthEnd)
                : Optional.empty();
        BigDecimal prevEom = prevEomOpt.orElse(null);
        BigDecimal balanceDelta = prevEom != null
                ? currentBalance.subtract(prevEom).setScale(2, RoundingMode.HALF_UP)
                : null;

        FinancialHealthIndicator balanceComparison;
        if (!balanceSummary.configured()) {
            balanceComparison = new FinancialHealthIndicator(
                    "balanceComparison",
                    "Tracked balance",
                    false,
                    null,
                    null,
                    currency,
                    "NEUTRAL",
                    "Set your opening balance to track balance changes over time.",
                    null
            );
        } else if (prevEom == null) {
            balanceComparison = new FinancialHealthIndicator(
                    "balanceComparison",
                    "Tracked balance",
                    true,
                    MoneyFormatter.format(currentBalance, currency),
                    currentBalance,
                    currency,
                    currentBalance.compareTo(BigDecimal.ZERO) < 0 ? "CAUTION" : "NEUTRAL",
                    "Opening balance starts after the previous month end, so no prior month-end baseline is available yet.",
                    "Current tracked balance"
            );
        } else {
            String deltaPrefix = balanceDelta.compareTo(BigDecimal.ZERO) > 0 ? "+" : "";
            String status = balanceDelta.compareTo(BigDecimal.ZERO) > 0
                    ? "GOOD"
                    : balanceDelta.compareTo(BigDecimal.ZERO) < 0 ? "WATCH" : "NEUTRAL";
            balanceComparison = new FinancialHealthIndicator(
                    "balanceComparison",
                    "Tracked balance vs last month",
                    true,
                    deltaPrefix + MoneyFormatter.format(balanceDelta, currency),
                    balanceDelta,
                    currency,
                    status,
                    String.format(
                            "Current tracked balance %s compared to %s at the end of %s.",
                            MoneyFormatter.format(currentBalance, currency),
                            MoneyFormatter.format(prevEom, currency),
                            targetMonth.minusMonths(1)
                    ),
                    "Vs " + prevMonthEnd
            );
        }

        return new FinancialHealthResponse(
                targetMonth.toString(),
                spending.comparisonMode(),
                currency,
                savingsRate,
                budgetUtilization,
                incomeVsExpenses,
                momSpending,
                recurringCommitments,
                balanceComparison,
                prevEom,
                currentBalance,
                balanceDelta
        );
    }
}
