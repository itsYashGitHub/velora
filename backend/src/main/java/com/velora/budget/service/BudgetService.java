package com.velora.budget.service;

import com.velora.budget.dto.CategoryBudgetProgressResponse;
import com.velora.budget.dto.MonthlyBudgetProgressResponse;
import com.velora.budget.dto.UpsertCategoryBudgetRequest;
import com.velora.budget.dto.UpsertMonthlyBudgetRequest;
import com.velora.budget.entity.CategoryBudget;
import com.velora.budget.entity.MonthlyBudget;
import com.velora.budget.repository.CategoryBudgetRepository;
import com.velora.budget.repository.MonthlyBudgetRepository;
import com.velora.category.entity.Category;
import com.velora.category.entity.TransactionType;
import com.velora.category.service.CategoryService;
import com.velora.common.exception.ApiException;
import com.velora.transaction.repository.CategorySpendAggregate;
import com.velora.transaction.repository.TransactionRepository;
import com.velora.transaction.repository.TypeAggregate;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BudgetService {

    private static final BigDecimal ZERO_MONEY = BigDecimal.ZERO.setScale(2, RoundingMode.UNNECESSARY);
    private static final BigDecimal HUNDRED = new BigDecimal("100");
    private static final BigDecimal WARNING_THRESHOLD = new BigDecimal("80.00");

    private final MonthlyBudgetRepository monthlyBudgetRepository;
    private final CategoryBudgetRepository categoryBudgetRepository;
    private final TransactionRepository transactionRepository;
    private final CategoryService categoryService;
    private final UserService userService;

    public BudgetService(
            MonthlyBudgetRepository monthlyBudgetRepository,
            CategoryBudgetRepository categoryBudgetRepository,
            TransactionRepository transactionRepository,
            CategoryService categoryService,
            UserService userService
    ) {
        this.monthlyBudgetRepository = monthlyBudgetRepository;
        this.categoryBudgetRepository = categoryBudgetRepository;
        this.transactionRepository = transactionRepository;
        this.categoryService = categoryService;
        this.userService = userService;
    }

    @Transactional
    public MonthlyBudgetProgressResponse upsertMonthlyBudget(UUID userId, UpsertMonthlyBudgetRequest request) {
        UserProfileResponse profile = userService.getCurrentUserProfile(userId);
        YearMonth ym = parseYearMonth(request.yearMonth());
        boolean enabled = request.enabled() == null || request.enabled();

        MonthlyBudget budget = monthlyBudgetRepository.findByUserIdAndYearMonth(userId, ym.toString())
                .map(existing -> {
                    existing.setBudgetAmount(request.budgetAmount());
                    existing.setEnabled(enabled);
                    return existing;
                })
                .orElseGet(() -> new MonthlyBudget(userId, ym.toString(), request.budgetAmount(), enabled));

        MonthlyBudget saved = monthlyBudgetRepository.saveAndFlush(budget);
        BigDecimal spent = computeMonthlyExpenseTotal(userId, ym);
        return buildMonthlyProgress(saved, ym, spent, profile.preferences().preferredCurrency());
    }

    @Transactional(readOnly = true)
    public MonthlyBudgetProgressResponse getMonthlyBudgetProgress(UUID userId, String rawYearMonth) {
        UserProfileResponse profile = userService.getCurrentUserProfile(userId);
        YearMonth ym = resolveYearMonth(rawYearMonth, profile.preferences().timezone());
        BigDecimal spent = computeMonthlyExpenseTotal(userId, ym);
        Optional<MonthlyBudget> optional = monthlyBudgetRepository.findByUserIdAndYearMonth(userId, ym.toString());
        return buildMonthlyProgress(optional.orElse(null), ym, spent, profile.preferences().preferredCurrency());
    }

    @Transactional(readOnly = true)
    public List<MonthlyBudgetProgressResponse> listHistoricalMonthlyBudgets(UUID userId, int limit) {
        UserProfileResponse profile = userService.getCurrentUserProfile(userId);
        int safeLimit = Math.max(1, Math.min(limit, 24));
        List<MonthlyBudget> records = monthlyBudgetRepository.findByUserIdOrderByYearMonthDesc(
                userId,
                PageRequest.of(0, safeLimit)
        );
        return records.stream()
                .map(record -> {
                    YearMonth ym = YearMonth.parse(record.getYearMonth().trim());
                    BigDecimal spent = computeMonthlyExpenseTotal(userId, ym);
                    return buildMonthlyProgress(record, ym, spent, profile.preferences().preferredCurrency());
                })
                .toList();
    }

    @Transactional
    public CategoryBudgetProgressResponse upsertCategoryBudget(UUID userId, UpsertCategoryBudgetRequest request) {
        userService.findActiveUserById(userId);
        YearMonth ym = parseYearMonth(request.yearMonth());
        Category category = categoryService.requireAccessibleCategoryForType(
                userId, request.categoryId(), TransactionType.EXPENSE);

        CategoryBudget budget = categoryBudgetRepository
                .findByUserIdAndYearMonthAndCategoryId(userId, ym.toString(), category.getId())
                .map(existing -> {
                    existing.setBudgetAmount(request.budgetAmount());
                    return existing;
                })
                .orElseGet(() -> new CategoryBudget(userId, ym.toString(), category.getId(), request.budgetAmount()));

        CategoryBudget saved = categoryBudgetRepository.saveAndFlush(budget);
        Map<UUID, BigDecimal> spendByCategory = computeExpenseByCategory(userId, ym);
        BigDecimal spent = spendByCategory.getOrDefault(category.getId(), ZERO_MONEY);
        return buildCategoryProgress(saved, category.getName(), spent);
    }

    @Transactional(readOnly = true)
    public List<CategoryBudgetProgressResponse> listCategoryBudgetProgress(UUID userId, String rawYearMonth) {
        UserProfileResponse profile = userService.getCurrentUserProfile(userId);
        YearMonth ym = resolveYearMonth(rawYearMonth, profile.preferences().timezone());
        List<CategoryBudget> budgets = categoryBudgetRepository
                .findByUserIdAndYearMonthOrderByCreatedAtAsc(userId, ym.toString());
        if (budgets.isEmpty()) {
            return List.of();
        }

        Set<UUID> catIds = new HashSet<>();
        budgets.forEach(b -> catIds.add(b.getCategoryId()));
        Map<UUID, String> names = categoryService.getCategoryNamesByIds(userId, catIds);
        Map<UUID, BigDecimal> spendByCategory = computeExpenseByCategory(userId, ym);

        return budgets.stream()
                .map(b -> buildCategoryProgress(
                        b,
                        names.getOrDefault(b.getCategoryId(), "Uncategorized"),
                        spendByCategory.getOrDefault(b.getCategoryId(), ZERO_MONEY)
                ))
                .toList();
    }

    @Transactional
    public void deleteCategoryBudget(UUID userId, UUID id) {
        userService.findActiveUserById(userId);
        CategoryBudget existing = categoryBudgetRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "CATEGORY_BUDGET_NOT_FOUND",
                        "Category budget was not found."
                ));
        categoryBudgetRepository.delete(existing);
        categoryBudgetRepository.flush();
    }

    public YearMonth resolveYearMonth(String rawYearMonth, String timezone) {
        if (rawYearMonth == null || rawYearMonth.isBlank()) {
            return YearMonth.now(ZoneId.of(timezone));
        }
        return parseYearMonth(rawYearMonth.trim());
    }

    public YearMonth parseYearMonth(String value) {
        try {
            return YearMonth.parse(value.trim());
        } catch (DateTimeParseException ex) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_MONTH",
                    "Month must use YYYY-MM format."
            );
        }
    }

    private BigDecimal computeMonthlyExpenseTotal(UUID userId, YearMonth ym) {
        LocalDate from = ym.atDay(1);
        LocalDate to = ym.atEndOfMonth();
        List<TypeAggregate> aggregates = transactionRepository.aggregateTotalsByTypeInDateRange(userId, from, to);
        for (TypeAggregate agg : aggregates) {
            if (agg.type() == TransactionType.EXPENSE && agg.totalAmount() != null) {
                return agg.totalAmount().setScale(2, RoundingMode.HALF_UP);
            }
        }
        return ZERO_MONEY;
    }

    private Map<UUID, BigDecimal> computeExpenseByCategory(UUID userId, YearMonth ym) {
        LocalDate from = ym.atDay(1);
        LocalDate to = ym.atEndOfMonth();
        List<CategorySpendAggregate> rows = transactionRepository.aggregateTotalsByCategoryInDateRange(
                userId, TransactionType.EXPENSE, from, to);
        Map<UUID, BigDecimal> map = new HashMap<>();
        for (CategorySpendAggregate row : rows) {
            if (row.totalAmount() != null) {
                map.put(row.categoryId(), row.totalAmount().setScale(2, RoundingMode.HALF_UP));
            }
        }
        return map;
    }

    private MonthlyBudgetProgressResponse buildMonthlyProgress(
            MonthlyBudget budget,
            YearMonth ym,
            BigDecimal spent,
            String preferredCurrency
    ) {
        if (budget == null) {
            return new MonthlyBudgetProgressResponse(
                    null,
                    ym.toString(),
                    false,
                    false,
                    ZERO_MONEY,
                    spent,
                    ZERO_MONEY,
                    ZERO_MONEY,
                    ZERO_MONEY,
                    "UNCONFIGURED",
                    preferredCurrency
            );
        }

        BigDecimal limit = budget.getBudgetAmount().setScale(2, RoundingMode.HALF_UP);
        if (!budget.isEnabled()) {
            return new MonthlyBudgetProgressResponse(
                    budget.getId(),
                    ym.toString(),
                    true,
                    false,
                    limit,
                    spent,
                    ZERO_MONEY,
                    ZERO_MONEY,
                    ZERO_MONEY,
                    "DISABLED",
                    preferredCurrency
            );
        }

        BigDecimal remaining = limit.subtract(spent).setScale(2, RoundingMode.HALF_UP);
        BigDecimal exceeded = spent.compareTo(limit) > 0
                ? spent.subtract(limit).setScale(2, RoundingMode.HALF_UP)
                : ZERO_MONEY;
        BigDecimal utilization = computeUtilization(spent, limit);
        String status = classifyStatus(spent, limit, utilization);

        return new MonthlyBudgetProgressResponse(
                budget.getId(),
                ym.toString(),
                true,
                true,
                limit,
                spent,
                remaining,
                exceeded,
                utilization,
                status,
                preferredCurrency
        );
    }

    private CategoryBudgetProgressResponse buildCategoryProgress(
            CategoryBudget budget,
            String categoryName,
            BigDecimal spent
    ) {
        BigDecimal limit = budget.getBudgetAmount().setScale(2, RoundingMode.HALF_UP);
        BigDecimal remaining = limit.subtract(spent).setScale(2, RoundingMode.HALF_UP);
        BigDecimal exceeded = spent.compareTo(limit) > 0
                ? spent.subtract(limit).setScale(2, RoundingMode.HALF_UP)
                : ZERO_MONEY;
        BigDecimal utilization = computeUtilization(spent, limit);
        String status = classifyStatus(spent, limit, utilization);

        return new CategoryBudgetProgressResponse(
                budget.getId(),
                budget.getYearMonth().trim(),
                budget.getCategoryId(),
                categoryName,
                limit,
                spent,
                remaining,
                exceeded,
                utilization,
                status
        );
    }

    private BigDecimal computeUtilization(BigDecimal spent, BigDecimal limit) {
        if (limit.compareTo(BigDecimal.ZERO) <= 0) {
            return ZERO_MONEY;
        }
        return spent.multiply(HUNDRED).divide(limit, 2, RoundingMode.HALF_UP);
    }

    private String classifyStatus(BigDecimal spent, BigDecimal limit, BigDecimal utilization) {
        if (limit.compareTo(BigDecimal.ZERO) <= 0) {
            return spent.compareTo(BigDecimal.ZERO) > 0 ? "EXCEEDED" : "NORMAL";
        }
        if (spent.compareTo(limit) >= 0) {
            return "EXCEEDED";
        }
        if (utilization.compareTo(WARNING_THRESHOLD) >= 0) {
            return "WARNING";
        }
        return "NORMAL";
    }
}
