package com.velora.transaction.dto;

import com.velora.category.entity.TransactionType;
import com.velora.transaction.entity.PaymentMethod;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record UpdateTransactionRequest(
        TransactionType type,

        @DecimalMin(value = "0.01", message = "Amount must be greater than zero.")
        @Digits(integer = 17, fraction = 2, message = "Amount can have up to 17 integer digits and 2 decimal places.")
        BigDecimal amount,

        @Size(max = 160, message = "Description must be 160 characters or fewer.")
        String description,

        UUID categoryId,

        PaymentMethod paymentMethod,

        @Size(max = 120, message = "Merchant or payee must be 120 characters or fewer.")
        String merchantOrPayee,

        LocalDate transactionDate,

        @Size(max = 500, message = "Notes must be 500 characters or fewer.")
        String notes
) {
}
