package com.velora.transaction.repository;

import com.velora.category.entity.TransactionType;
import java.math.BigDecimal;

public record MonthlyTypeAggregate(
        int year,
        int month,
        TransactionType type,
        BigDecimal totalAmount
) {
}
