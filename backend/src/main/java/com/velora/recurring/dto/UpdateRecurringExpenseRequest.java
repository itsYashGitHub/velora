package com.velora.recurring.dto;

import com.velora.recurring.entity.RecurrenceFrequency;
import com.velora.transaction.entity.PaymentMethod;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record UpdateRecurringExpenseRequest(
        @Size(max = 120, message = "Name must be 120 characters or fewer.")
        String name,

        @Size(max = 120, message = "Merchant or lender must be 120 characters or fewer.")
        String merchantOrLender,

        @DecimalMin(value = "0.01", message = "Amount must be greater than zero.")
        @Digits(integer = 17, fraction = 2, message = "Amount can have up to 2 decimal places.")
        BigDecimal amount,

        UUID categoryId,

        RecurrenceFrequency frequency,

        @Min(value = 1, message = "Day of month must be between 1 and 31.")
        @Max(value = 31, message = "Day of month must be between 1 and 31.")
        Integer expectedDayOfMonth,

        @Min(value = 1, message = "Billing month must be between 1 and 12.")
        @Max(value = 12, message = "Billing month must be between 1 and 12.")
        Integer billingMonth,

        PaymentMethod paymentMethod,

        LocalDate startDate,

        LocalDate endDate,

        Boolean clearEndDate,

        @Min(value = 1, message = "Total installments must be at least 1.")
        Integer totalInstallments,

        Boolean clearTotalInstallments
) {
}
