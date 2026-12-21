package com.velora.analytics.service;

import com.velora.analytics.dto.CategorySpendingResponse;
import com.velora.analytics.dto.CategorySpendingResponse.CategorySpendingItem;
import com.velora.analytics.dto.MonthlyAnalyticsSummaryResponse;
import com.velora.analytics.dto.MonthlyComparisonResponse;
import com.velora.analytics.dto.MonthlyComparisonResponse.MonthlyComparisonPoint;
import com.velora.budget.dto.MonthlyBudgetProgressResponse;
import com.velora.budget.service.BudgetService;
import com.velora.category.entity.TransactionType;
import com.velora.category.service.CategoryService;
import com.velora.transaction.repository.CategorySpendAggregate;
import com.velora.transaction.repository.MonthlyTypeAggregate;
import com.velora.transaction.repository.TransactionRepository;
import com.velora.transaction.repository.TypeAggregate;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AnalyticsService {

    private static final BigDecimal ZERO_MONEY = BigDecimal.ZERO.setScale(2, RoundingMode.UNNECESSARY);
    private static final BigDecimal HUNDRED = new BigDecimal("100");

    private final TransactionRepository transactionRepository;
    private final CategoryService categoryService;
    private final BudgetService budgetService;
    private final UserService userService;

    public AnalyticsService(
            TransactionRepository transactionRepository,
            CategoryService categoryService,
            BudgetService budgetService,
            UserService userService
    ) {
        this.transactionRepository = transactionRepository;
        this.categoryService = categoryService;
        this.budgetService = budgetService;
        this.userService = userService;
    }

    @Transactional(readOnly = true)
    public MonthlyAnalyticsSummaryResponse getMonthlySummary(UUID userId, String rawYearMonth) {
        UserProfileResponse profile = userService.getCurrentUserProfile(userId);
        YearMonth ym = budgetService.resolveYearMonth(rawYearMonth, profile.preferences().timezone());
        LocalDate from = ym.atDay(1);
        LocalDate to = ym.atEndOfMonth();

        List<TypeAggregate> aggregates = transactionRepository.aggregateTotalsByTypeInDateRange(userId, from, to);
        BigDecimal totalIncome = ZERO_MONEY;
        BigDecimal totalExpenses = ZERO_MONEY;
        long txCount = 0L;

        for (TypeAggregate agg : aggregates) {
            BigDecimal amount = agg.totalAmount() != null
                    ? agg.totalAmount().setScale(2, RoundingMode.HALF_UP)
                    : ZERO_MONEY;
            if (agg.type() == TransactionType.INCOME) {
                totalIncome = totalIncome.add(amount);
            } else if (agg.type() == TransactionType.EXPENSE) {
                totalExpenses = totalExpenses.add(amount);
            }
            txCount += agg.transactionCount();
        }

        BigDecimal netSavings = totalIncome.subtract(totalExpenses).setScale(2, RoundingMode.HALF_UP);
        MonthlyBudgetProgressResponse budget = budgetService.getMonthlyBudgetProgress(userId, ym.toString());

        return new MonthlyAnalyticsSummaryResponse(
                ym.toString(),
                profile.preferences().preferredCurrency(),
                totalIncome,
                totalExpenses,
                netSavings,
                txCount,
                budget
        );
    }

    @Transactional(readOnly = true)
    public CategorySpendingResponse getCategorySpending(UUID userId, String rawYearMonth) {
        UserProfileResponse profile = userService.getCurrentUserProfile(userId);
        YearMonth ym = budgetService.resolveYearMonth(rawYearMonth, profile.preferences().timezone());
        LocalDate from = ym.atDay(1);
        LocalDate to = ym.atEndOfMonth();

        List<CategorySpendAggregate> rows = transactionRepository.aggregateTotalsByCategoryInDateRange(
                userId, TransactionType.EXPENSE, from, to);

        BigDecimal totalExpenses = ZERO_MONEY;
        for (CategorySpendAggregate row : rows) {
            if (row.totalAmount() != null) {
                totalExpenses = totalExpenses.add(row.totalAmount().setScale(2, RoundingMode.HALF_UP));
            }
        }

        Set<UUID> categoryIds = rows.stream()
                .map(CategorySpendAggregate::categoryId)
                .collect(Collectors.toSet());
        Map<UUID, String> names = categoryService.getCategoryNamesByIds(userId, categoryIds);

        BigDecimal denominator = totalExpenses;
        List<CategorySpendingItem> items = rows.stream()
                .map(row -> {
                    BigDecimal amount = row.totalAmount() != null
                            ? row.totalAmount().setScale(2, RoundingMode.HALF_UP)
                            : ZERO_MONEY;
                    BigDecimal pct = denominator.compareTo(BigDecimal.ZERO) > 0
                            ? amount.multiply(HUNDRED).divide(denominator, 2, RoundingMode.HALF_UP)
                            : ZERO_MONEY;
                    return new CategorySpendingItem(
                            row.categoryId(),
                            names.getOrDefault(row.categoryId(), "Uncategorized"),
                            amount,
                            pct
                    );
                })
                .toList();

        return new CategorySpendingResponse(
                ym.toString(),
                profile.preferences().preferredCurrency(),
                totalExpenses,
                items
        );
    }

    @Transactional(readOnly = true)
    public MonthlyComparisonResponse getMonthlyComparison(
            UUID userId,
            String rawEndYearMonth,
            int months
    ) {
        UserProfileResponse profile = userService.getCurrentUserProfile(userId);
        int safeMonths = Math.max(1, Math.min(months, 24));
        YearMonth endYm = budgetService.resolveYearMonth(rawEndYearMonth, profile.preferences().timezone());
        YearMonth startYm = endYm.minusMonths(safeMonths - 1L);

        List<MonthlyTypeAggregate> rows = transactionRepository.aggregateMonthlyTotalsInDateRange(
                userId,
                startYm.atDay(1),
                endYm.atEndOfMonth()
        );

        Map<YearMonth, BigDecimal> incomeMap = new HashMap<>();
        Map<YearMonth, BigDecimal> expenseMap = new HashMap<>();
        for (MonthlyTypeAggregate row : rows) {
            YearMonth ym = YearMonth.of(row.year(), row.month());
            BigDecimal amount = row.totalAmount() != null
                    ? row.totalAmount().setScale(2, RoundingMode.HALF_UP)
                    : ZERO_MONEY;
            if (row.type() == TransactionType.INCOME) {
                incomeMap.merge(ym, amount, BigDecimal::add);
            } else if (row.type() == TransactionType.EXPENSE) {
                expenseMap.merge(ym, amount, BigDecimal::add);
            }
        }

        List<MonthlyComparisonPoint> points = new ArrayList<>();
        YearMonth cursor = startYm;
        while (!cursor.isAfter(endYm)) {
            BigDecimal income = incomeMap.getOrDefault(cursor, ZERO_MONEY).setScale(2, RoundingMode.HALF_UP);
            BigDecimal expense = expenseMap.getOrDefault(cursor, ZERO_MONEY).setScale(2, RoundingMode.HALF_UP);
            BigDecimal savings = income.subtract(expense).setScale(2, RoundingMode.HALF_UP);
            points.add(new MonthlyComparisonPoint(cursor.toString(), income, expense, savings));
            cursor = cursor.plusMonths(1);
        }

        return new MonthlyComparisonResponse(profile.preferences().preferredCurrency(), points);
    }
}
