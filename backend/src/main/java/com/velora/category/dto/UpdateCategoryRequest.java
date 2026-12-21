package com.velora.category.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateCategoryRequest(
        @NotBlank(message = "Category name is required.")
        @Size(min = 1, max = 60, message = "Category name must be between 1 and 60 characters.")
        String name
) {
}
