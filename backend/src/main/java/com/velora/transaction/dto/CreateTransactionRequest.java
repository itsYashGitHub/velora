package com.velora.transaction.dto;

import com.velora.category.entity.TransactionType;
import com.velora.transaction.entity.PaymentMethod;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record CreateTransactionRequest(
        @NotNull(message = "Transaction type is required.")
        TransactionType type,

        @NotNull(message = "Amount is required.")
        @DecimalMin(value = "0.01", message = "Amount must be greater than zero.")
        @Digits(integer = 17, fraction = 2, message = "Amount can have up to 17 integer digits and 2 decimal places.")
        BigDecimal amount,

        @NotBlank(message = "Description is required.")
        @Size(max = 160, message = "Description must be 160 characters or fewer.")
        String description,

        @NotNull(message = "Category is required.")
        UUID categoryId,

        @NotNull(message = "Payment method is required.")
        PaymentMethod paymentMethod,

        @Size(max = 120, message = "Merchant or payee must be 120 characters or fewer.")
        String merchantOrPayee,

        @NotNull(message = "Transaction date is required.")
        LocalDate transactionDate,

        @Size(max = 500, message = "Notes must be 500 characters or fewer.")
        String notes
) {
}
