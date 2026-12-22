package com.velora.transaction.repository;

import java.math.BigDecimal;
import java.util.UUID;

public record MonthlyCategorySpendAggregate(
        int year,
        int month,
        UUID categoryId,
        BigDecimal totalAmount,
        long transactionCount
) {
}
