package com.velora.insights.service;

import com.velora.category.entity.TransactionType;
import com.velora.category.service.CategoryService;
import com.velora.insights.config.InsightsProperties;
import com.velora.insights.dto.SpendingInsightsResponse.UnusualSpendingObservation;
import com.velora.transaction.repository.DailyCategorySpendAggregate;
import com.velora.transaction.repository.MonthlyCategorySpendAggregate;
import com.velora.transaction.repository.TransactionRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Deterministic unusual-spending detector comparing recent daily category spend against
 * up to 3 completed prior months' per-entry category baseline. Requires sufficient history
 * before flagging to avoid false alarms on brand-new or one-time categories.
 */
@Service
public class UnusualSpendingDetectionService {

    private static final BigDecimal HUNDRED = new BigDecimal("100");

    private final TransactionRepository transactionRepository;
    private final CategoryService categoryService;
    private final InsightsProperties properties;

    public UnusualSpendingDetectionService(
            TransactionRepository transactionRepository,
            CategoryService categoryService,
            InsightsProperties properties
    ) {
        this.transactionRepository = transactionRepository;
        this.categoryService = categoryService;
        this.properties = properties;
    }

    @Transactional(readOnly = true)
    public List<UnusualSpendingObservation> detectForMonth(
            UUID userId,
            YearMonth targetMonth,
            LocalDate asOfDate,
            String preferredCurrency
    ) {
        LocalDate monthStart = targetMonth.atDay(1);
        LocalDate observationEnd = targetMonth.atEndOfMonth().isBefore(asOfDate)
                ? targetMonth.atEndOfMonth()
                : asOfDate;
        if (observationEnd.isBefore(monthStart)) {
            return List.of();
        }

        int lookbackDays = Math.max(1, properties.getUnusualLookbackDays());
        LocalDate lookbackStart = observationEnd.minusDays(lookbackDays - 1L);
        if (lookbackStart.isBefore(monthStart)) {
            lookbackStart = monthStart;
        }

        YearMonth baselineStartMonth = targetMonth.minusMonths(properties.getProjectionMaxHistoryMonths());
        YearMonth baselineEndMonth = targetMonth.minusMonths(1);

        List<MonthlyCategorySpendAggregate> baselineRows =
                transactionRepository.aggregateMonthlyCategoryTotalsInDateRange(
                        userId,
                        TransactionType.EXPENSE,
                        baselineStartMonth.atDay(1),
                        baselineEndMonth.atEndOfMonth()
                );

        if (baselineRows.isEmpty()) {
            return List.of();
        }

        Map<UUID, CategoryBaseline> baselines = new HashMap<>();
        for (MonthlyCategorySpendAggregate row : baselineRows) {
            if (row.totalAmount() == null || row.transactionCount() <= 0) {
                continue;
            }
            CategoryBaseline baseline = baselines.computeIfAbsent(row.categoryId(), ignored -> new CategoryBaseline());
            baseline.months.add(YearMonth.of(row.year(), row.month()));
            baseline.totalAmount = baseline.totalAmount.add(row.totalAmount());
            baseline.transactionCount += row.transactionCount();
        }

        List<DailyCategorySpendAggregate> recentRows =
                transactionRepository.aggregateDailyCategoryTotalsInDateRange(
                        userId,
                        TransactionType.EXPENSE,
                        lookbackStart,
                        observationEnd
                );

        if (recentRows.isEmpty()) {
            return List.of();
        }

        Set<UUID> candidateCategoryIds = new HashSet<>();
        for (DailyCategorySpendAggregate row : recentRows) {
            candidateCategoryIds.add(row.categoryId());
        }
        Map<UUID, String> categoryNames = categoryService.getCategoryNamesByIds(userId, candidateCategoryIds);

        Map<UUID, UnusualSpendingObservation> highestByCategory = new HashMap<>();
        int minMonths = Math.max(1, properties.getUnusualMinBaselineMonths());
        int minTxCount = Math.max(1, properties.getUnusualMinHistoricalTransactions());
        BigDecimal multiplier = properties.getUnusualSpikeMultiplier();
        BigDecimal minAmountDelta = properties.getUnusualMinAmount();

        for (DailyCategorySpendAggregate row : recentRows) {
            CategoryBaseline baseline = baselines.get(row.categoryId());
            if (baseline == null
                    || baseline.months.size() < minMonths
                    || baseline.transactionCount < minTxCount
                    || row.totalAmount() == null) {
                continue;
            }

            BigDecimal avgPerEntry = baseline.totalAmount.divide(
                    BigDecimal.valueOf(baseline.transactionCount),
                    2,
                    RoundingMode.HALF_UP
            );
            if (avgPerEntry.compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }

            BigDecimal observed = row.totalAmount().setScale(2, RoundingMode.HALF_UP);
            BigDecimal threshold = avgPerEntry.multiply(multiplier).setScale(2, RoundingMode.HALF_UP);
            BigDecimal delta = observed.subtract(avgPerEntry);

            if (observed.compareTo(threshold) >= 0 && delta.compareTo(minAmountDelta) >= 0) {
                BigDecimal ratioPercent = observed.multiply(HUNDRED)
                        .divide(avgPerEntry, 2, RoundingMode.HALF_UP);
                String catName = categoryNames.getOrDefault(row.categoryId(), "Uncategorized");
                String explanation = String.format(
                        "Your %s spending on %s (%s) was %s of your typical %s entry average "
                                + "across %d entries over %d prior months.",
                        catName,
                        row.transactionDate(),
                        MoneyFormatter.format(observed, preferredCurrency),
                        MoneyFormatter.formatPercent(ratioPercent),
                        MoneyFormatter.format(avgPerEntry, preferredCurrency),
                        baseline.transactionCount,
                        baseline.months.size()
                );

                UnusualSpendingObservation observation = new UnusualSpendingObservation(
                        row.categoryId(),
                        catName,
                        row.transactionDate(),
                        observed,
                        avgPerEntry,
                        ratioPercent,
                        baseline.months.size(),
                        explanation
                );

                UnusualSpendingObservation existing = highestByCategory.get(row.categoryId());
                if (existing == null || observation.ratioPercent().compareTo(existing.ratioPercent()) > 0) {
                    highestByCategory.put(row.categoryId(), observation);
                }
            }
        }

        List<UnusualSpendingObservation> result = new ArrayList<>(highestByCategory.values());
        result.sort(Comparator.comparing(UnusualSpendingObservation::ratioPercent).reversed());
        return result;
    }

    private static final class CategoryBaseline {
        final Set<YearMonth> months = new HashSet<>();
        BigDecimal totalAmount = BigDecimal.ZERO;
        long transactionCount = 0L;
    }
}
