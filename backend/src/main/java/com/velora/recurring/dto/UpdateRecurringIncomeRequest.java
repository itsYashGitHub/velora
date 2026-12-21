package com.velora.recurring.dto;

import com.velora.transaction.entity.PaymentMethod;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record UpdateRecurringIncomeRequest(
        @Size(max = 120, message = "Income name must be 120 characters or fewer.")
        String name,

        @DecimalMin(value = "0.01", message = "Expected amount must be greater than zero.")
        @Digits(integer = 17, fraction = 2, message = "Expected amount can have up to 2 decimal places.")
        BigDecimal expectedAmount,

        UUID categoryId,

        @Min(value = 1, message = "Day of month must be between 1 and 31.")
        @Max(value = 31, message = "Day of month must be between 1 and 31.")
        Integer expectedDayOfMonth,

        PaymentMethod paymentMethod,

        LocalDate startDate,

        LocalDate endDate,

        Boolean clearEndDate
) {
}
