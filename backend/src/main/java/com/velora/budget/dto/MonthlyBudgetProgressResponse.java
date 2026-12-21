package com.velora.budget.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import java.math.BigDecimal;
import java.util.UUID;

public record MonthlyBudgetProgressResponse(
        UUID id,
        String yearMonth,
        boolean configured,
        boolean enabled,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal budgetAmount,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal spentAmount,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal remainingAmount,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal exceededAmount,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal utilizationPercent,
        String status,
        String preferredCurrency
) {
}
