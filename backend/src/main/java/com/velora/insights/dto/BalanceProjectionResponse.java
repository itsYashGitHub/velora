package com.velora.insights.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import com.velora.recurring.entity.RecurringSourceType;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record BalanceProjectionResponse(
        String status,
        String yearMonth,
        LocalDate asOfDate,
        int daysElapsed,
        int daysRemaining,
        String preferredCurrency,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal currentTrackedBalance,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal expectedRemainingIncome,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal expectedRemainingRecurringExpenses,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal estimatedRemainingVariableExpenses,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal projectedMonthEndBalance,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal dailyVariableEstimate,
        int baselineMonthsUsed,
        long baselineExpenseCount,
        List<ProjectionScheduleItem> upcomingIncomeItems,
        List<ProjectionScheduleItem> upcomingExpenseItems,
        String methodology,
        String disclaimer,
        String message
) {
    public static final String DEFAULT_DISCLAIMER =
            "This projection is an estimate based on your recorded balance, active recurring schedules, "
                    + "and historical non-recurring spending. It is not a guaranteed bank balance.";

    public record ProjectionScheduleItem(
            UUID scheduleId,
            RecurringSourceType sourceType,
            String name,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal amount,
            LocalDate expectedDate
    ) {
    }
}
