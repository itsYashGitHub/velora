package com.velora.transaction.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;

public record CreateFinancialProfileRequest(
        @NotNull(message = "Opening balance is required.")
        @DecimalMin(value = "0.00", message = "Opening balance cannot be negative.")
        @Digits(integer = 17, fraction = 2, message = "Opening balance can have up to 17 integer digits and 2 decimal places.")
        BigDecimal openingBalance,

        @NotNull(message = "Opening balance date is required.")
        LocalDate openingBalanceDate,

        @DecimalMin(value = "0.00", message = "Low balance threshold cannot be negative.")
        @Digits(integer = 17, fraction = 2, message = "Low balance threshold can have up to 17 integer digits and 2 decimal places.")
        BigDecimal lowBalanceThreshold
) {
    public CreateFinancialProfileRequest(BigDecimal openingBalance, LocalDate openingBalanceDate) {
        this(openingBalance, openingBalanceDate, null);
    }
}
