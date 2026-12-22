package com.velora.insights.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record SpendingInsightsResponse(
        String yearMonth,
        String comparisonMode,
        String comparisonLabel,
        String preferredCurrency,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal currentIncome,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal previousIncome,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal incomeDeltaAmount,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal incomeDeltaPercent,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal currentExpenses,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal previousExpenses,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal expenseDeltaAmount,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal expenseDeltaPercent,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal currentSavings,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal previousSavings,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal savingsDeltaAmount,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal savingsRatePercent,
        RecurringCommitmentSummary recurringSummary,
        List<CategoryComparisonItem> categoryComparisons,
        List<UnusualSpendingObservation> unusualObservations,
        List<SpendingInsight> insights,
        boolean hasSufficientHistory
) {
    public record SpendingInsight(
            String id,
            String category,
            String title,
            String explanation,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal amount,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal percentage,
            String comparisonPeriod,
            String recommendedAction,
            String severity
    ) {
    }

    public record CategoryComparisonItem(
            UUID categoryId,
            String categoryName,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal currentAmount,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal previousAmount,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal deltaAmount,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal deltaPercent,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal threeMonthAverage,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal sharePercent
    ) {
    }

    public record RecurringCommitmentSummary(
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal monthlyRecurringIncome,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal monthlyEmiTotal,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal monthlySubscriptionTotal,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal totalMonthlyCommitments,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal commitmentsPercentOfIncome,
            int activeIncomeSchedules,
            int activeEmiSchedules,
            int activeSubscriptionSchedules
    ) {
    }

    public record UnusualSpendingObservation(
            UUID categoryId,
            String categoryName,
            LocalDate observedDate,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal observedAmount,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal historicalAverage,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal ratioPercent,
            int baselineMonths,
            String explanation
    ) {
    }
}
