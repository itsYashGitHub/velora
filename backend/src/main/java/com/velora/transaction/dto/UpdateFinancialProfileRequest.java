package com.velora.transaction.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import java.math.BigDecimal;
import java.time.LocalDate;

public record UpdateFinancialProfileRequest(
        @DecimalMin(value = "0.00", message = "Opening balance cannot be negative.")
        @Digits(integer = 17, fraction = 2, message = "Opening balance can have up to 17 integer digits and 2 decimal places.")
        BigDecimal openingBalance,

        LocalDate openingBalanceDate
) {
}
