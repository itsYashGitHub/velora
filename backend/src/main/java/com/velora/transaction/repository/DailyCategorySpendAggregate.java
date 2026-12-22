package com.velora.transaction.repository;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record DailyCategorySpendAggregate(
        UUID categoryId,
        LocalDate transactionDate,
        BigDecimal totalAmount,
        long transactionCount
) {
}
