package com.velora.transaction.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import java.math.BigDecimal;
import java.time.LocalDate;

public record BalanceSummaryResponse(
        boolean configured,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal openingBalance,
        LocalDate openingBalanceDate,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal totalIncome,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal totalExpenses,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal trackedBalance,
        long eligibleTransactionCount,
        String preferredCurrency,
        String disclaimer
) {
    public static final String DEFAULT_DISCLAIMER =
            "Estimated personal-finance tracking figure based on your opening balance and recorded transactions "
                    + "(credit-card purchases count as expenses at purchase time). Not a live bank or cash balance.";
}
