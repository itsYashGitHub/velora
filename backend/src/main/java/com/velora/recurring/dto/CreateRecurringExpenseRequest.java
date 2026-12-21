package com.velora.recurring.dto;

import com.velora.recurring.entity.RecurrenceFrequency;
import com.velora.recurring.entity.RecurringExpenseKind;
import com.velora.transaction.entity.PaymentMethod;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record CreateRecurringExpenseRequest(
        @NotNull(message = "Expense kind is required (EMI or SUBSCRIPTION).")
        RecurringExpenseKind kind,

        @NotBlank(message = "Name is required.")
        @Size(max = 120, message = "Name must be 120 characters or fewer.")
        String name,

        @Size(max = 120, message = "Merchant or lender must be 120 characters or fewer.")
        String merchantOrLender,

        @NotNull(message = "Amount is required.")
        @DecimalMin(value = "0.01", message = "Amount must be greater than zero.")
        @Digits(integer = 17, fraction = 2, message = "Amount can have up to 2 decimal places.")
        BigDecimal amount,

        @NotNull(message = "Expense category is required.")
        UUID categoryId,

        RecurrenceFrequency frequency,

        @NotNull(message = "Expected debit day is required.")
        @Min(value = 1, message = "Day of month must be between 1 and 31.")
        @Max(value = 31, message = "Day of month must be between 1 and 31.")
        Integer expectedDayOfMonth,

        @Min(value = 1, message = "Billing month must be between 1 and 12.")
        @Max(value = 12, message = "Billing month must be between 1 and 12.")
        Integer billingMonth,

        PaymentMethod paymentMethod,

        @NotNull(message = "Start date is required.")
        LocalDate startDate,

        LocalDate endDate,

        @Min(value = 1, message = "Total installments must be at least 1.")
        Integer totalInstallments
) {
}
