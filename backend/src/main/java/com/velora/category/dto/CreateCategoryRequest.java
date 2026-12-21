package com.velora.category.dto;

import com.velora.category.entity.TransactionType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateCategoryRequest(
        @NotBlank(message = "Category name is required.")
        @Size(min = 1, max = 60, message = "Category name must be between 1 and 60 characters.")
        String name,

        @NotNull(message = "Transaction type is required.")
        TransactionType type
) {
}
