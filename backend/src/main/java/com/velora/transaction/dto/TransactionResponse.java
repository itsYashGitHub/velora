package com.velora.transaction.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import com.velora.category.entity.TransactionType;
import com.velora.transaction.entity.PaymentMethod;
import com.velora.transaction.entity.Transaction;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record TransactionResponse(
        UUID id,
        TransactionType type,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal amount,
        String description,
        UUID categoryId,
        String categoryName,
        PaymentMethod paymentMethod,
        String merchantOrPayee,
        LocalDate transactionDate,
        String notes,
        boolean includedInBalance,
        boolean isRecurring,
        String recurringSourceType,
        UUID recurringSourceId,
        Instant createdAt,
        Instant updatedAt
) {
    public static TransactionResponse from(
            Transaction transaction,
            String categoryName,
            LocalDate openingBalanceDate
    ) {
        boolean included = openingBalanceDate != null
                && !transaction.getTransactionDate().isBefore(openingBalanceDate);
        return new TransactionResponse(
                transaction.getId(),
                transaction.getType(),
                transaction.getAmount().setScale(2, RoundingMode.HALF_UP),
                transaction.getDescription(),
                transaction.getCategoryId(),
                categoryName,
                transaction.getPaymentMethod(),
                transaction.getMerchantOrPayee(),
                transaction.getTransactionDate(),
                transaction.getNotes(),
                included,
                transaction.isRecurring(),
                transaction.getRecurringSourceType(),
                transaction.getRecurringSourceId(),
                transaction.getCreatedAt(),
                transaction.getUpdatedAt()
        );
    }
}
