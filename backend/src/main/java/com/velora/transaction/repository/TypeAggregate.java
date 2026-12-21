package com.velora.transaction.repository;

import com.velora.category.entity.TransactionType;
import java.math.BigDecimal;

public record TypeAggregate(
        TransactionType type,
        BigDecimal totalAmount,
        long transactionCount
) {
}
