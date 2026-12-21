package com.velora.budget.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.math.BigDecimal;

public record UpsertMonthlyBudgetRequest(
        @NotNull(message = "Month is required (YYYY-MM).")
        @Pattern(regexp = "^[0-9]{4}-(0[1-9]|1[0-2])$", message = "Month must use YYYY-MM format.")
        String yearMonth,

        @NotNull(message = "Budget amount is required.")
        @DecimalMin(value = "0.00", message = "Budget amount cannot be negative.")
        @Digits(integer = 17, fraction = 2, message = "Budget amount can have up to 2 decimal places.")
        BigDecimal budgetAmount,

        Boolean enabled
) {
}
