package com.velora.transaction.repository;

import java.math.BigDecimal;
import java.util.UUID;

public record CategorySpendAggregate(
        UUID categoryId,
        BigDecimal totalAmount
) {
}
