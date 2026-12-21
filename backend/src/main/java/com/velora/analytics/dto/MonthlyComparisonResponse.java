package com.velora.analytics.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import java.math.BigDecimal;
import java.util.List;

public record MonthlyComparisonResponse(
        String preferredCurrency,
        List<MonthlyComparisonPoint> months
) {
    public record MonthlyComparisonPoint(
            String yearMonth,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal totalIncome,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal totalExpenses,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal netSavings
    ) {
    }
}
