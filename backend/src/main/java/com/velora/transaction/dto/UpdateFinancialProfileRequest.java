package com.velora.transaction.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import java.math.BigDecimal;
import java.time.LocalDate;

public record UpdateFinancialProfileRequest(
        @DecimalMin(value = "0.00", message = "Opening balance cannot be negative.")
        @Digits(integer = 17, fraction = 2, message = "Opening balance can have up to 17 integer digits and 2 decimal places.")
        BigDecimal openingBalance,

        LocalDate openingBalanceDate,

        @DecimalMin(value = "0.00", message = "Low balance threshold cannot be negative.")
        @Digits(integer = 17, fraction = 2, message = "Low balance threshold can have up to 17 integer digits and 2 decimal places.")
        BigDecimal lowBalanceThreshold,

        Boolean clearLowBalanceThreshold
) {
    public UpdateFinancialProfileRequest(BigDecimal openingBalance, LocalDate openingBalanceDate) {
        this(openingBalance, openingBalanceDate, null, null);
    }
}
