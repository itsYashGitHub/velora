package com.velora.insights.service;

import com.velora.budget.service.BudgetService;
import com.velora.category.entity.TransactionType;
import com.velora.category.service.CategoryService;
import com.velora.insights.config.InsightsProperties;
import com.velora.insights.dto.SpendingInsightsResponse;
import com.velora.insights.dto.SpendingInsightsResponse.CategoryComparisonItem;
import com.velora.insights.dto.SpendingInsightsResponse.RecurringCommitmentSummary;
import com.velora.insights.dto.SpendingInsightsResponse.SpendingInsight;
import com.velora.insights.dto.SpendingInsightsResponse.UnusualSpendingObservation;
import com.velora.recurring.entity.RecurrenceFrequency;
import com.velora.recurring.entity.RecurringExpenseKind;
import com.velora.recurring.entity.RecurringExpenseSchedule;
import com.velora.recurring.entity.RecurringIncomeSchedule;
import com.velora.recurring.entity.RecurringScheduleStatus;
import com.velora.recurring.repository.RecurringExpenseScheduleRepository;
import com.velora.recurring.repository.RecurringIncomeScheduleRepository;
import com.velora.transaction.repository.CategorySpendAggregate;
import com.velora.transaction.repository.MonthlyCategorySpendAggregate;
import com.velora.transaction.repository.TransactionRepository;
import com.velora.transaction.repository.TypeAggregate;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SpendingInsightService {

    private static final BigDecimal ZERO_MONEY = BigDecimal.ZERO.setScale(2, RoundingMode.UNNECESSARY);
    private static final BigDecimal HUNDRED = new BigDecimal("100");
    private static final BigDecimal TWELVE = new BigDecimal("12");
    private static final DateTimeFormatter MONTH_LABEL = DateTimeFormatter.ofPattern("MMM yyyy", Locale.ENGLISH);

    private final TransactionRepository transactionRepository;
    private final CategoryService categoryService;
    private final BudgetService budgetService;
    private final RecurringIncomeScheduleRepository recurringIncomeRepository;
    private final RecurringExpenseScheduleRepository recurringExpenseRepository;
    private final UnusualSpendingDetectionService unusualSpendingDetectionService;
    private final UserService userService;
    private final InsightsProperties properties;

    public SpendingInsightService(
            TransactionRepository transactionRepository,
            CategoryService categoryService,
            BudgetService budgetService,
            RecurringIncomeScheduleRepository recurringIncomeRepository,
            RecurringExpenseScheduleRepository recurringExpenseRepository,
            UnusualSpendingDetectionService unusualSpendingDetectionService,
            UserService userService,
            InsightsProperties properties
    ) {
        this.transactionRepository = transactionRepository;
        this.categoryService = categoryService;
        this.budgetService = budgetService;
        this.recurringIncomeRepository = recurringIncomeRepository;
        this.recurringExpenseRepository = recurringExpenseRepository;
        this.unusualSpendingDetectionService = unusualSpendingDetectionService;
        this.userService = userService;
        this.properties = properties;
    }

    @Transactional(readOnly = true)
    public SpendingInsightsResponse getSpendingInsights(UUID userId, String rawYearMonth) {
        UserProfileResponse profile = userService.getCurrentUserProfile(userId);
        String timezone = profile.preferences().timezone();
        LocalDate today = LocalDate.now(ZoneId.of(timezone));
        YearMonth targetMonth = budgetService.resolveYearMonth(rawYearMonth, timezone);
        return computeSpendingInsights(userId, targetMonth, today, profile.preferences().preferredCurrency());
    }

    @Transactional(readOnly = true)
    public SpendingInsightsResponse computeSpendingInsights(
            UUID userId,
            YearMonth targetMonth,
            LocalDate today,
            String currency
    ) {
        YearMonth currentCalendarMonth = YearMonth.from(today);
        YearMonth previousMonth = targetMonth.minusMonths(1);

        boolean isMonthToDate = targetMonth.equals(currentCalendarMonth);
        String comparisonMode = isMonthToDate ? "MONTH_TO_DATE" : "FULL_MONTH";

        LocalDate currentStart = targetMonth.atDay(1);
        LocalDate currentEnd = isMonthToDate ? today : targetMonth.atEndOfMonth();

        LocalDate prevStart = previousMonth.atDay(1);
        int prevEndDay = isMonthToDate
                ? Math.min(today.getDayOfMonth(), previousMonth.lengthOfMonth())
                : previousMonth.lengthOfMonth();
        LocalDate prevEnd = previousMonth.atDay(prevEndDay);

        String comparisonLabel = isMonthToDate
                ? String.format(
                        "Month-to-date: %s days 1–%d vs %s days 1–%d",
                        targetMonth.format(MONTH_LABEL),
                        today.getDayOfMonth(),
                        previousMonth.format(MONTH_LABEL),
                        prevEndDay
                )
                : String.format(
                        "Full month: %s vs %s",
                        targetMonth.format(MONTH_LABEL),
                        previousMonth.format(MONTH_LABEL)
                );

        Totals currentTotals = aggregateTotals(userId, currentStart, currentEnd);
        Totals previousTotals = aggregateTotals(userId, prevStart, prevEnd);

        BigDecimal incomeDelta = currentTotals.income.subtract(previousTotals.income).setScale(2, RoundingMode.HALF_UP);
        BigDecimal incomeDeltaPct = safePercentChange(incomeDelta, previousTotals.income);

        BigDecimal expenseDelta = currentTotals.expenses.subtract(previousTotals.expenses).setScale(2, RoundingMode.HALF_UP);
        BigDecimal expenseDeltaPct = safePercentChange(expenseDelta, previousTotals.expenses);

        BigDecimal currentSavings = currentTotals.income.subtract(currentTotals.expenses).setScale(2, RoundingMode.HALF_UP);
        BigDecimal previousSavings = previousTotals.income.subtract(previousTotals.expenses).setScale(2, RoundingMode.HALF_UP);
        BigDecimal savingsDelta = currentSavings.subtract(previousSavings).setScale(2, RoundingMode.HALF_UP);
        BigDecimal savingsRatePct = currentTotals.income.compareTo(BigDecimal.ZERO) > 0
                ? currentSavings.multiply(HUNDRED).divide(currentTotals.income, 2, RoundingMode.HALF_UP)
                : null;

        // Category comparisons + 3-month completed historical average
        List<CategoryComparisonItem> categoryComparisons = buildCategoryComparisons(
                userId, targetMonth, currentStart, currentEnd, prevStart, prevEnd, currentTotals.expenses
        );

        // Prior 3-month history check
        YearMonth avgStartMonth = targetMonth.minusMonths(3);
        YearMonth avgEndMonth = targetMonth.minusMonths(1);
        List<MonthlyCategorySpendAggregate> historyRows =
                transactionRepository.aggregateMonthlyCategoryTotalsInDateRange(
                        userId, TransactionType.EXPENSE, avgStartMonth.atDay(1), avgEndMonth.atEndOfMonth());
        boolean hasSufficientHistory = previousTotals.transactionCount > 0 || !historyRows.isEmpty();

        // Recurring commitments (scheduled monthly equivalents — never mixed with generated tx sums)
        RecurringCommitmentSummary recurringSummary = buildRecurringSummary(userId);

        // Unusual spending observations
        List<UnusualSpendingObservation> unusualObservations =
                unusualSpendingDetectionService.detectForMonth(userId, targetMonth, today, currency);

        // Synthesize deduplicated, data-backed insights
        List<SpendingInsight> insights = synthesizeInsights(
                currency,
                comparisonLabel,
                comparisonMode,
                isMonthToDate,
                currentTotals,
                previousTotals,
                expenseDelta,
                expenseDeltaPct,
                currentSavings,
                previousSavings,
                savingsDelta,
                savingsRatePct,
                categoryComparisons,
                recurringSummary,
                unusualObservations,
                hasSufficientHistory
        );

        return new SpendingInsightsResponse(
                targetMonth.toString(),
                comparisonMode,
                comparisonLabel,
                currency,
                currentTotals.income,
                previousTotals.income,
                incomeDelta,
                incomeDeltaPct,
                currentTotals.expenses,
                previousTotals.expenses,
                expenseDelta,
                expenseDeltaPct,
                currentSavings,
                previousSavings,
                savingsDelta,
                savingsRatePct,
                recurringSummary,
                categoryComparisons,
                unusualObservations,
                insights,
                hasSufficientHistory
        );
    }

    public RecurringCommitmentSummary buildRecurringSummary(UUID userId) {
        List<RecurringIncomeSchedule> activeIncome =
                recurringIncomeRepository.findByUserIdAndStatus(userId, RecurringScheduleStatus.ACTIVE);
        List<RecurringExpenseSchedule> activeExpenses =
                recurringExpenseRepository.findByUserIdAndStatus(userId, RecurringScheduleStatus.ACTIVE);

        BigDecimal monthlyRecurringIncome = ZERO_MONEY;
        for (RecurringIncomeSchedule schedule : activeIncome) {
            monthlyRecurringIncome = monthlyRecurringIncome.add(
                    schedule.getExpectedAmount().setScale(2, RoundingMode.HALF_UP));
        }

        BigDecimal monthlyEmi = ZERO_MONEY;
        BigDecimal monthlySubscriptions = ZERO_MONEY;
        int emiCount = 0;
        int subCount = 0;

        for (RecurringExpenseSchedule schedule : activeExpenses) {
            BigDecimal amount = schedule.getAmount().setScale(2, RoundingMode.HALF_UP);
            BigDecimal monthlyEquivalent = schedule.getFrequency() == RecurrenceFrequency.YEARLY
                    ? amount.divide(TWELVE, 2, RoundingMode.HALF_UP)
                    : amount;

            if (schedule.getKind() == RecurringExpenseKind.EMI) {
                monthlyEmi = monthlyEmi.add(monthlyEquivalent);
                emiCount++;
            } else {
                monthlySubscriptions = monthlySubscriptions.add(monthlyEquivalent);
                subCount++;
            }
        }

        BigDecimal totalCommitments = monthlyEmi.add(monthlySubscriptions).setScale(2, RoundingMode.HALF_UP);
        BigDecimal pctOfIncome = monthlyRecurringIncome.compareTo(BigDecimal.ZERO) > 0
                ? totalCommitments.multiply(HUNDRED).divide(monthlyRecurringIncome, 2, RoundingMode.HALF_UP)
                : null;

        return new RecurringCommitmentSummary(
                monthlyRecurringIncome.setScale(2, RoundingMode.HALF_UP),
                monthlyEmi.setScale(2, RoundingMode.HALF_UP),
                monthlySubscriptions.setScale(2, RoundingMode.HALF_UP),
                totalCommitments,
                pctOfIncome,
                activeIncome.size(),
                emiCount,
                subCount
        );
    }

    private List<CategoryComparisonItem> buildCategoryComparisons(
            UUID userId,
            YearMonth targetMonth,
            LocalDate currentStart,
            LocalDate currentEnd,
            LocalDate prevStart,
            LocalDate prevEnd,
            BigDecimal totalCurrentExpenses
    ) {
        List<CategorySpendAggregate> currentRows = transactionRepository.aggregateTotalsByCategoryInDateRange(
                userId, TransactionType.EXPENSE, currentStart, currentEnd);
        List<CategorySpendAggregate> prevRows = transactionRepository.aggregateTotalsByCategoryInDateRange(
                userId, TransactionType.EXPENSE, prevStart, prevEnd);

        Map<UUID, BigDecimal> currentMap = new HashMap<>();
        for (CategorySpendAggregate row : currentRows) {
            if (row.totalAmount() != null) {
                currentMap.put(row.categoryId(), row.totalAmount().setScale(2, RoundingMode.HALF_UP));
            }
        }
        Map<UUID, BigDecimal> prevMap = new HashMap<>();
        for (CategorySpendAggregate row : prevRows) {
            if (row.totalAmount() != null) {
                prevMap.put(row.categoryId(), row.totalAmount().setScale(2, RoundingMode.HALF_UP));
            }
        }

        // Compute completed 3-month baseline average per category (across months where user logged expenses)
        YearMonth avgStart = targetMonth.minusMonths(3);
        YearMonth avgEnd = targetMonth.minusMonths(1);
        List<MonthlyCategorySpendAggregate> avgRows =
                transactionRepository.aggregateMonthlyCategoryTotalsInDateRange(
                        userId, TransactionType.EXPENSE, avgStart.atDay(1), avgEnd.atEndOfMonth());
        Set<YearMonth> activePriorMonths = new HashSet<>();
        Map<UUID, BigDecimal> priorSumByCategory = new HashMap<>();
        for (MonthlyCategorySpendAggregate row : avgRows) {
            if (row.totalAmount() != null) {
                activePriorMonths.add(YearMonth.of(row.year(), row.month()));
                priorSumByCategory.merge(
                        row.categoryId(),
                        row.totalAmount().setScale(2, RoundingMode.HALF_UP),
                        BigDecimal::add
                );
            }
        }
        int avgMonthCount = activePriorMonths.size();

        Set<UUID> allCategoryIds = new HashSet<>();
        allCategoryIds.addAll(currentMap.keySet());
        allCategoryIds.addAll(prevMap.keySet());
        if (allCategoryIds.isEmpty()) {
            return List.of();
        }
        Map<UUID, String> categoryNames = categoryService.getCategoryNamesByIds(userId, allCategoryIds);

        List<CategoryComparisonItem> items = new ArrayList<>();
        for (UUID categoryId : allCategoryIds) {
            BigDecimal current = currentMap.getOrDefault(categoryId, ZERO_MONEY);
            BigDecimal previous = prevMap.getOrDefault(categoryId, ZERO_MONEY);
            BigDecimal delta = current.subtract(previous).setScale(2, RoundingMode.HALF_UP);
            BigDecimal deltaPct = safePercentChange(delta, previous);
            BigDecimal sharePct = totalCurrentExpenses.compareTo(BigDecimal.ZERO) > 0
                    ? current.multiply(HUNDRED).divide(totalCurrentExpenses, 2, RoundingMode.HALF_UP)
                    : ZERO_MONEY;

            BigDecimal threeMonthAvg = null;
            if (avgMonthCount > 0 && priorSumByCategory.containsKey(categoryId)) {
                threeMonthAvg = priorSumByCategory.get(categoryId)
                        .divide(BigDecimal.valueOf(avgMonthCount), 2, RoundingMode.HALF_UP);
            }

            items.add(new CategoryComparisonItem(
                    categoryId,
                    categoryNames.getOrDefault(categoryId, "Uncategorized"),
                    current,
                    previous,
                    delta,
                    deltaPct,
                    threeMonthAvg,
                    sharePct
            ));
        }

        items.sort(Comparator.comparing(CategoryComparisonItem::currentAmount).reversed()
                .thenComparing(CategoryComparisonItem::previousAmount, Comparator.reverseOrder()));
        return items;
    }

    private List<SpendingInsight> synthesizeInsights(
            String currency,
            String comparisonLabel,
            String comparisonMode,
            boolean isMonthToDate,
            Totals currentTotals,
            Totals previousTotals,
            BigDecimal expenseDelta,
            BigDecimal expenseDeltaPct,
            BigDecimal currentSavings,
            BigDecimal previousSavings,
            BigDecimal savingsDelta,
            BigDecimal savingsRatePct,
            List<CategoryComparisonItem> categoryComparisons,
            RecurringCommitmentSummary recurringSummary,
            List<UnusualSpendingObservation> unusualObservations,
            boolean hasSufficientHistory
    ) {
        List<SpendingInsight> insights = new ArrayList<>();
        Set<String> seenIds = new LinkedHashSet<>();

        // 1. Overall month-over-month expense comparison
        if (hasSufficientHistory && previousTotals.expenses.compareTo(BigDecimal.ZERO) > 0
                && currentTotals.expenses.compareTo(BigDecimal.ZERO) > 0
                && expenseDeltaPct != null
                && expenseDeltaPct.abs().compareTo(new BigDecimal("5.00")) >= 0) {
            boolean increased = expenseDelta.compareTo(BigDecimal.ZERO) > 0;
            String title = increased ? "Spending is pacing higher" : "Spending is lower than last period";
            String explanation = increased
                    ? String.format(
                            "Total expenses increased by %s (%s) compared to the same window last month.",
                            MoneyFormatter.formatPercent(expenseDeltaPct.abs()),
                            MoneyFormatter.format(expenseDelta.abs(), currency)
                    )
                    : String.format(
                            "You spent %s (%s) less compared to the same window last month.",
                            MoneyFormatter.format(expenseDelta.abs(), currency),
                            MoneyFormatter.formatPercent(expenseDeltaPct.abs())
                    );
            addUnique(
                    insights,
                    seenIds,
                    new SpendingInsight(
                            "mom-expense",
                            "COMPARISON",
                            title,
                            explanation,
                            expenseDelta.abs(),
                            expenseDeltaPct.abs(),
                            comparisonLabel,
                            increased ? "Review categories with the largest increases below." : null,
                            increased && expenseDeltaPct.compareTo(new BigDecimal("20.00")) >= 0 ? "WARNING" : "INFO"
                    )
            );
        }

        // 2. Top spending category share
        if (currentTotals.expenses.compareTo(BigDecimal.ZERO) > 0 && !categoryComparisons.isEmpty()) {
            CategoryComparisonItem top = categoryComparisons.get(0);
            if (top.currentAmount().compareTo(BigDecimal.ZERO) > 0) {
                addUnique(
                        insights,
                        seenIds,
                        new SpendingInsight(
                                "top-category-" + top.categoryId(),
                                "CATEGORY",
                                top.categoryName() + " leads spending",
                                String.format(
                                        "%s accounts for %s of your expenses (%s) in this period.",
                                        top.categoryName(),
                                        MoneyFormatter.formatPercent(top.sharePercent()),
                                        MoneyFormatter.format(top.currentAmount(), currency)
                                ),
                                top.currentAmount(),
                                top.sharePercent(),
                                comparisonMode.equals("MONTH_TO_DATE") ? "Current month-to-date" : "Selected month",
                                null,
                                "INFO"
                        )
                );
            }
        }

        // 3. Largest meaningful category increase & decrease
        CategoryComparisonItem biggestIncrease = null;
        CategoryComparisonItem biggestDecrease = null;
        for (CategoryComparisonItem item : categoryComparisons) {
            if (item.previousAmount().compareTo(BigDecimal.ZERO) <= 0
                    || item.deltaPercent() == null
                    || item.deltaAmount().abs().compareTo(properties.getCategoryChangeMinAmount()) < 0
                    || item.deltaPercent().abs().compareTo(properties.getCategoryChangeMinPercent()) < 0) {
                continue;
            }
            if (item.deltaAmount().compareTo(BigDecimal.ZERO) > 0) {
                if (biggestIncrease == null
                        || item.deltaAmount().compareTo(biggestIncrease.deltaAmount()) > 0) {
                    biggestIncrease = item;
                }
            } else if (item.deltaAmount().compareTo(BigDecimal.ZERO) < 0) {
                if (biggestDecrease == null
                        || item.deltaAmount().compareTo(biggestDecrease.deltaAmount()) < 0) {
                    biggestDecrease = item;
                }
            }
        }

        if (biggestIncrease != null) {
            addUnique(
                    insights,
                    seenIds,
                    new SpendingInsight(
                            "cat-increase-" + biggestIncrease.categoryId(),
                            "CATEGORY",
                            biggestIncrease.categoryName() + " increased",
                            String.format(
                                    "Your %s expenses increased by %s (%s) compared to the prior period.",
                                    biggestIncrease.categoryName(),
                                    MoneyFormatter.formatPercent(biggestIncrease.deltaPercent()),
                                    MoneyFormatter.format(biggestIncrease.deltaAmount(), currency)
                            ),
                            biggestIncrease.deltaAmount(),
                            biggestIncrease.deltaPercent(),
                            comparisonLabel,
                            "Consider checking recent " + biggestIncrease.categoryName().toLowerCase(Locale.ENGLISH)
                                    + " entries or setting a category budget.",
                            biggestIncrease.deltaPercent().compareTo(new BigDecimal("25.00")) >= 0 ? "WARNING" : "INFO"
                    )
            );
        }

        if (biggestDecrease != null) {
            addUnique(
                    insights,
                    seenIds,
                    new SpendingInsight(
                            "cat-decrease-" + biggestDecrease.categoryId(),
                            "CATEGORY",
                            "Lower " + biggestDecrease.categoryName() + " spending",
                            String.format(
                                    "You spent %s less on %s (%s reduction) than the prior period.",
                                    MoneyFormatter.format(biggestDecrease.deltaAmount().abs(), currency),
                                    biggestDecrease.categoryName(),
                                    MoneyFormatter.formatPercent(biggestDecrease.deltaPercent().abs())
                            ),
                            biggestDecrease.deltaAmount().abs(),
                            biggestDecrease.deltaPercent().abs(),
                            comparisonLabel,
                            null,
                            "INFO"
                    )
            );
        }

        // 4. Category above 3-month average (distinct from top-increase insight)
        for (CategoryComparisonItem item : categoryComparisons) {
            if (isMonthToDate || item.threeMonthAverage() == null
                    || item.threeMonthAverage().compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }
            if (biggestIncrease != null && biggestIncrease.categoryId().equals(item.categoryId())) {
                continue;
            }
            BigDecimal diffVsAvg = item.currentAmount().subtract(item.threeMonthAverage());
            if (diffVsAvg.compareTo(properties.getCategoryChangeMinAmount()) >= 0
                    && diffVsAvg.multiply(HUNDRED)
                    .divide(item.threeMonthAverage(), 2, RoundingMode.HALF_UP)
                    .compareTo(new BigDecimal("15.00")) >= 0) {
                addUnique(
                        insights,
                        seenIds,
                        new SpendingInsight(
                                "cat-above-avg-" + item.categoryId(),
                                "CATEGORY",
                                item.categoryName() + " above average",
                                String.format(
                                        "You spent %s more on %s than your recent monthly average (%s).",
                                        MoneyFormatter.format(diffVsAvg, currency),
                                        item.categoryName(),
                                        MoneyFormatter.format(item.threeMonthAverage(), currency)
                                ),
                                diffVsAvg,
                                null,
                                "Vs prior monthly average",
                                null,
                                "INFO"
                        )
                );
                break;
            }
        }

        // 5. Savings insight (only when income > 0)
        if (savingsRatePct != null) {
            boolean positiveSavings = currentSavings.compareTo(BigDecimal.ZERO) >= 0;
            String title = positiveSavings
                    ? "Savings rate: " + MoneyFormatter.formatPercent(savingsRatePct)
                    : "Expenses exceeded income";
            String explanation = positiveSavings
                    ? String.format(
                            "You saved %s of your recorded income (%s net) in this period.",
                            MoneyFormatter.formatPercent(savingsRatePct),
                            MoneyFormatter.format(currentSavings, currency)
                    )
                    : String.format(
                            "Recorded expenses exceeded recorded income by %s in this period.",
                            MoneyFormatter.format(currentSavings.abs(), currency)
                    );
            if (hasSufficientHistory && previousTotals.income.compareTo(BigDecimal.ZERO) > 0
                    && savingsDelta.abs().compareTo(new BigDecimal("500.00")) >= 0) {
                String deltaWord = savingsDelta.compareTo(BigDecimal.ZERO) > 0 ? "increased" : "decreased";
                explanation += String.format(
                        " Net savings %s by %s compared to the previous period.",
                        deltaWord,
                        MoneyFormatter.format(savingsDelta.abs(), currency)
                );
            }
            addUnique(
                    insights,
                    seenIds,
                    new SpendingInsight(
                            "savings-rate",
                            "SAVINGS",
                            title,
                            explanation,
                            currentSavings,
                            savingsRatePct,
                            comparisonMode.equals("MONTH_TO_DATE") ? "Current month-to-date" : "Selected month",
                            positiveSavings ? null : "Review non-essential categories to restore positive savings.",
                            positiveSavings ? "INFO" : "WARNING"
                    )
            );
        }

        // 6. Recurring commitments insight
        if (recurringSummary.totalMonthlyCommitments().compareTo(BigDecimal.ZERO) > 0) {
            String explanation;
            if (recurringSummary.commitmentsPercentOfIncome() != null) {
                explanation = String.format(
                        "Active EMIs (%s) and subscriptions (%s) total %s per month — %s of your expected recurring income.",
                        MoneyFormatter.format(recurringSummary.monthlyEmiTotal(), currency),
                        MoneyFormatter.format(recurringSummary.monthlySubscriptionTotal(), currency),
                        MoneyFormatter.format(recurringSummary.totalMonthlyCommitments(), currency),
                        MoneyFormatter.formatPercent(recurringSummary.commitmentsPercentOfIncome())
                );
            } else {
                explanation = String.format(
                        "Active EMIs (%s) and subscriptions (%s) total %s per month equivalent.",
                        MoneyFormatter.format(recurringSummary.monthlyEmiTotal(), currency),
                        MoneyFormatter.format(recurringSummary.monthlySubscriptionTotal(), currency),
                        MoneyFormatter.format(recurringSummary.totalMonthlyCommitments(), currency)
                );
            }
            String severity = recurringSummary.commitmentsPercentOfIncome() != null
                    && recurringSummary.commitmentsPercentOfIncome().compareTo(new BigDecimal("50.00")) >= 0
                    ? "WARNING"
                    : "INFO";
            addUnique(
                    insights,
                    seenIds,
                    new SpendingInsight(
                            "recurring-commitments",
                            "RECURRING",
                            "Monthly fixed commitments",
                            explanation,
                            recurringSummary.totalMonthlyCommitments(),
                            recurringSummary.commitmentsPercentOfIncome(),
                            "Active recurring schedules",
                            "Scheduled figures are tracked separately from generated transactions and never double-counted.",
                            severity
                    )
            );
        }

        // 7. Unusual spending observations (cap to top 2 to keep concise)
        int unusualAdded = 0;
        for (UnusualSpendingObservation obs : unusualObservations) {
            if (unusualAdded >= 2) {
                break;
            }
            addUnique(
                    insights,
                    seenIds,
                    new SpendingInsight(
                            "unusual-" + obs.categoryId() + "-" + obs.observedDate(),
                            "UNUSUAL",
                            "Unusual " + obs.categoryName() + " spend",
                            obs.explanation(),
                            obs.observedAmount(),
                            obs.ratioPercent(),
                            "Vs 3-month category average",
                            "Double-check whether this was a one-off purchase or a new pattern.",
                            "WARNING"
                    )
            );
            unusualAdded++;
        }

        return insights;
    }

    private void addUnique(List<SpendingInsight> target, Set<String> seenIds, SpendingInsight insight) {
        if (seenIds.add(insight.id())) {
            target.add(insight);
        }
    }

    private Totals aggregateTotals(UUID userId, LocalDate fromDate, LocalDate toDate) {
        List<TypeAggregate> rows = transactionRepository.aggregateTotalsByTypeInDateRange(userId, fromDate, toDate);
        BigDecimal income = ZERO_MONEY;
        BigDecimal expenses = ZERO_MONEY;
        long txCount = 0L;
        for (TypeAggregate row : rows) {
            BigDecimal amount = row.totalAmount() != null
                    ? row.totalAmount().setScale(2, RoundingMode.HALF_UP)
                    : ZERO_MONEY;
            if (row.type() == TransactionType.INCOME) {
                income = income.add(amount);
            } else if (row.type() == TransactionType.EXPENSE) {
                expenses = expenses.add(amount);
            }
            txCount += row.transactionCount();
        }
        return new Totals(income, expenses, txCount);
    }

    private BigDecimal safePercentChange(BigDecimal delta, BigDecimal previous) {
        if (previous == null || previous.compareTo(BigDecimal.ZERO) <= 0) {
            return null;
        }
        return delta.multiply(HUNDRED).divide(previous, 2, RoundingMode.HALF_UP);
    }

    private record Totals(BigDecimal income, BigDecimal expenses, long transactionCount) {
    }
}
