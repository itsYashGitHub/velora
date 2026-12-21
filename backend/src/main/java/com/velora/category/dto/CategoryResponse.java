package com.velora.category.dto;

import com.velora.category.entity.Category;
import com.velora.category.entity.TransactionType;
import java.time.Instant;
import java.util.UUID;

public record CategoryResponse(
        UUID id,
        String name,
        TransactionType type,
        boolean isSystem,
        Instant createdAt,
        Instant updatedAt
) {
    public static CategoryResponse from(Category category) {
        return new CategoryResponse(
                category.getId(),
                category.getName(),
                category.getType(),
                category.isSystem(),
                category.getCreatedAt(),
                category.getUpdatedAt()
        );
    }
}
