package com.velora.ai.service;

import com.velora.ai.dto.AiDtos.AffordabilityResponse;
import com.velora.budget.dto.MonthlyBudgetProgressResponse;
import com.velora.budget.service.BudgetService;
import com.velora.insights.dto.BalanceProjectionResponse;
import com.velora.insights.service.BalanceProjectionService;
import com.velora.insights.service.MoneyFormatter;
import com.velora.transaction.dto.BalanceSummaryResponse;
import com.velora.transaction.service.FinancialProfileService;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 100% deterministic purchase affordability analyzer.
 * The LLM NEVER decides the affordability status or numerical balances.
 *
 * Classification rules (applied transparently in order):
 * - INSUFFICIENT_DATA: Opening balance unconfigured or no baseline spending history for projection.
 * - NOT_RECOMMENDED: Immediate balance after purchase < 0, OR projected month-end balance after
 *                    purchase < 0, OR purchase exceeds available cash before upcoming recurring expenses.
 * - CAUTION: Projected month-end balance after purchase is low (< 25% of purchase or < monthly
 *            recurring commitments or < 10% of current balance), OR purchase exceeds remaining monthly budget.
 * - COMFORTABLE: Positive post-purchase balance, positive comfortable projected month-end cushion,
 *                and fits within remaining monthly budget (when configured).
 */
@Service
public class AffordabilityService {

    private static final BigDecimal ZERO_MONEY = BigDecimal.ZERO.setScale(2, RoundingMode.UNNECESSARY);
    private static final BigDecimal TEN_PERCENT = new BigDecimal("0.10");
    private static final BigDecimal TWENTY_FIVE_PERCENT = new BigDecimal("0.25");

    private final FinancialProfileService financialProfileService;
    private final BalanceProjectionService balanceProjectionService;
    private final BudgetService budgetService;
    private final UserService userService;

    public AffordabilityService(
            FinancialProfileService financialProfileService,
            BalanceProjectionService balanceProjectionService,
            BudgetService budgetService,
            UserService userService
    ) {
        this.financialProfileService = financialProfileService;
        this.balanceProjectionService = balanceProjectionService;
        this.budgetService = budgetService;
        this.userService = userService;
    }

    @Transactional(readOnly = true)
    public AffordabilityResponse analyze(UUID userId, BigDecimal rawAmount, String description) {
        UserProfileResponse user = userService.getCurrentUserProfile(userId);
        String currency = user.preferences().preferredCurrency();
        String timezone = user.preferences().timezone();
        LocalDate today = LocalDate.now(ZoneId.of(timezone));
        YearMonth currentMonth = YearMonth.from(today);
        BigDecimal amount = rawAmount.setScale(2, RoundingMode.HALF_UP);
        String cleanDesc = (description == null || description.isBlank()) ? null : description.trim();

        return analyze(userId, amount, cleanDesc, currentMonth, today, currency);
    }

    @Transactional(readOnly = true)
    public AffordabilityResponse analyze(
            UUID userId,
            BigDecimal amount,
            String description,
            YearMonth currentMonth,
            LocalDate today,
            String currency
    ) {
        BalanceSummaryResponse summary = financialProfileService.getBalanceSummary(userId);
        if (!summary.configured()) {
            return new AffordabilityResponse(
                    amount, description, currency, "INSUFFICIENT_DATA",
                    ZERO_MONEY, amount.negate(), null, ZERO_MONEY, ZERO_MONEY, ZERO_MONEY,
                    null, null,
                    List.of("Your opening balance has not been configured yet, so affordability cannot be assessed reliably."),
                    AffordabilityResponse.DEFAULT_DISCLAIMER,
                    null, false
            );
        }

        BigDecimal currentBalance = summary.trackedBalance().setScale(2, RoundingMode.HALF_UP);
        BigDecimal balanceAfter = currentBalance.subtract(amount).setScale(2, RoundingMode.HALF_UP);

        MonthlyBudgetProgressResponse budget = budgetService.getMonthlyBudgetProgress(userId, currentMonth.toString());
        BigDecimal remainingBudget = (budget.configured() && budget.enabled())
                ? budget.remainingAmount().setScale(2, RoundingMode.HALF_UP)
                : null;

        BalanceProjectionResponse projection = balanceProjectionService.computeProjection(
                userId, currentMonth, today, currency);

        BigDecimal expectedIncome = projection.expectedRemainingIncome().setScale(2, RoundingMode.HALF_UP);
        BigDecimal upcomingRecurring = projection.expectedRemainingRecurringExpenses().setScale(2, RoundingMode.HALF_UP);
        BigDecimal estVariable = projection.estimatedRemainingVariableExpenses().setScale(2, RoundingMode.HALF_UP);
        BigDecimal projBefore = projection.projectedMonthEndBalance();
        BigDecimal projAfter = projBefore != null
                ? projBefore.subtract(amount).setScale(2, RoundingMode.HALF_UP)
                : null;

        List<String> reasons = new ArrayList<>();
        String status;

        BigDecimal immediateAfterRecurring = balanceAfter.subtract(upcomingRecurring);

        if (balanceAfter.compareTo(BigDecimal.ZERO) < 0) {
            status = "NOT_RECOMMENDED";
            reasons.add(String.format(
                    "This purchase exceeds your current tracked balance (%s) by %s.",
                    MoneyFormatter.format(currentBalance, currency),
                    MoneyFormatter.format(balanceAfter.abs(), currency)
            ));
        } else if (projBefore == null) {
            status = "INSUFFICIENT_DATA";
            reasons.add("There is not enough historical spending data to project your month-end balance reliably.");
            if (immediateAfterRecurring.compareTo(BigDecimal.ZERO) < 0) {
                reasons.add(String.format(
                        "Even without variable spending, balance after this purchase (%s) would not cover upcoming recurring commitments (%s).",
                        MoneyFormatter.format(balanceAfter, currency),
                        MoneyFormatter.format(upcomingRecurring, currency)
                ));
            }
        } else if (projAfter.compareTo(BigDecimal.ZERO) < 0) {
            status = "NOT_RECOMMENDED";
            reasons.add(String.format(
                    "Your projected month-end balance would drop from %s to %s after this purchase.",
                    MoneyFormatter.format(projBefore, currency),
                    MoneyFormatter.format(projAfter, currency)
            ));
        } else {
            boolean caution = false;

            if (immediateAfterRecurring.compareTo(BigDecimal.ZERO) < 0 && expectedIncome.compareTo(BigDecimal.ZERO) > 0) {
                caution = true;
                reasons.add(String.format(
                        "Covering upcoming recurring commitments (%s) relies on expected remaining income (%s), which is not guaranteed.",
                        MoneyFormatter.format(upcomingRecurring, currency),
                        MoneyFormatter.format(expectedIncome, currency)
                ));
            }

            if (remainingBudget != null && amount.compareTo(remainingBudget) > 0) {
                caution = true;
                reasons.add(String.format(
                        "This purchase exceeds your remaining monthly budget (%s) by %s.",
                        MoneyFormatter.format(remainingBudget, currency),
                        MoneyFormatter.format(amount.subtract(remainingBudget), currency)
                ));
            }

            BigDecimal minCushion = currentBalance.multiply(TEN_PERCENT)
                    .max(amount.multiply(TWENTY_FIVE_PERCENT))
                    .setScale(2, RoundingMode.HALF_UP);
            if (projAfter.compareTo(minCushion) < 0) {
                caution = true;
                reasons.add(String.format(
                        "Your projected month-end balance would drop to %s, leaving a narrow safety buffer.",
                        MoneyFormatter.format(projAfter, currency)
                ));
            }

            if (caution) {
                status = "CAUTION";
            } else {
                status = "COMFORTABLE";
                reasons.add(String.format(
                        "After accounting for upcoming recurring commitments (%s) and estimated variable spending (%s), "
                                + "your projected month-end balance remains %s.",
                        MoneyFormatter.format(upcomingRecurring, currency),
                        MoneyFormatter.format(estVariable, currency),
                        MoneyFormatter.format(projAfter, currency)
                ));
                if (remainingBudget != null) {
                    reasons.add(String.format(
                            "Fits within your remaining monthly budget of %s.",
                            MoneyFormatter.format(remainingBudget, currency)
                    ));
                }
            }
        }

        if (expectedIncome.compareTo(BigDecimal.ZERO) > 0 && !"CAUTION".equals(status)) {
            reasons.add(String.format(
                    "Note: projection includes %s of expected remaining income, which is not yet received.",
                    MoneyFormatter.format(expectedIncome, currency)
            ));
        }

        return new AffordabilityResponse(
                amount,
                description,
                currency,
                status,
                currentBalance,
                balanceAfter,
                remainingBudget,
                expectedIncome,
                upcomingRecurring,
                estVariable,
                projBefore,
                projAfter,
                reasons,
                AffordabilityResponse.DEFAULT_DISCLAIMER,
                null,
                false
        );
    }
}
