package com.velora.insights.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import java.math.BigDecimal;

public record FinancialHealthResponse(
        String yearMonth,
        String comparisonMode,
        String preferredCurrency,
        FinancialHealthIndicator savingsRate,
        FinancialHealthIndicator budgetUtilization,
        FinancialHealthIndicator incomeVsExpenses,
        FinancialHealthIndicator momSpendingChange,
        FinancialHealthIndicator recurringCommitments,
        FinancialHealthIndicator balanceComparison,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal previousMonthEndBalance,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal currentTrackedBalance,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal balanceDelta
) {
    public record FinancialHealthIndicator(
            String key,
            String label,
            boolean available,
            String valueDisplay,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal numericValue,
            String unit,
            String status,
            String explanation,
            String comparisonLabel
    ) {
    }
}
