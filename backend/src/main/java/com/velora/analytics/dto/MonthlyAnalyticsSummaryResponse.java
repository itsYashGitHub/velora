package com.velora.analytics.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import com.velora.budget.dto.MonthlyBudgetProgressResponse;
import java.math.BigDecimal;

public record MonthlyAnalyticsSummaryResponse(
        String yearMonth,
        String preferredCurrency,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal totalIncome,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal totalExpenses,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal netSavings,
        long transactionCount,
        MonthlyBudgetProgressResponse budget
) {
}
