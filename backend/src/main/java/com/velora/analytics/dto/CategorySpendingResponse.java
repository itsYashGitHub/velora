package com.velora.analytics.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record CategorySpendingResponse(
        String yearMonth,
        String preferredCurrency,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal totalExpenses,
        List<CategorySpendingItem> categories
) {
    public record CategorySpendingItem(
            UUID categoryId,
            String categoryName,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal amount,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal percentage
    ) {
    }
}
