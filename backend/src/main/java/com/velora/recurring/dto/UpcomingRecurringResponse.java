package com.velora.recurring.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import com.velora.recurring.entity.RecurringSourceType;
import com.velora.transaction.entity.PaymentMethod;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record UpcomingRecurringResponse(
        LocalDate asOfDate,
        String timezone,
        String preferredCurrency,
        List<UpcomingItem> upcomingIncome,
        List<UpcomingItem> upcomingExpenses,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal totalUpcomingIncome,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal totalUpcomingExpenses,
        String disclaimer
) {
    public static final String EXPECTED_DISCLAIMER =
            "Recurring entries represent expected income credits and expected expense debits scheduled in Velora. "
                    + "Velora is not connected to your bank account — edit or delete generated transactions if actual amounts differ.";

    public record UpcomingItem(
            UUID scheduleId,
            RecurringSourceType sourceType,
            String name,
            String merchantOrLender,
            String categoryName,
            PaymentMethod paymentMethod,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal amount,
            LocalDate expectedDate
    ) {
    }
}
