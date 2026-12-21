package com.velora.category.service;

import com.velora.category.dto.CategoryResponse;
import com.velora.category.dto.CreateCategoryRequest;
import com.velora.category.dto.UpdateCategoryRequest;
import com.velora.category.entity.Category;
import com.velora.category.entity.TransactionType;
import com.velora.category.repository.CategoryRepository;
import com.velora.common.exception.ApiException;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CategoryService {

    private final CategoryRepository categoryRepository;

    public CategoryService(CategoryRepository categoryRepository) {
        this.categoryRepository = categoryRepository;
    }

    @Transactional(readOnly = true)
    public List<CategoryResponse> listCategories(UUID userId, TransactionType type) {
        List<Category> categories = (type == null)
                ? categoryRepository.findAvailableByUserId(userId)
                : categoryRepository.findAvailableByUserIdAndType(userId, type);
        return categories.stream().map(CategoryResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public Category requireAccessibleCategoryForType(
            UUID userId,
            UUID categoryId,
            TransactionType expectedType
    ) {
        Category category = categoryRepository.findAccessibleByIdAndUserId(categoryId, userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "CATEGORY_NOT_FOUND",
                        "Selected category was not found."
                ));
        if (category.getType() != expectedType) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "CATEGORY_TYPE_MISMATCH",
                    "Selected category does not match the transaction type (" + expectedType + ")."
            );
        }
        return category;
    }

    @Transactional(readOnly = true)
    public Map<UUID, String> getCategoryNamesByIds(UUID userId, Collection<UUID> categoryIds) {
        if (categoryIds.isEmpty()) {
            return Map.of();
        }
        return categoryRepository.findAllAccessibleByIdsAndUserId(categoryIds, userId).stream()
                .collect(Collectors.toMap(Category::getId, Category::getName));
    }

    @Transactional
    public CategoryResponse createCustomCategory(UUID userId, CreateCategoryRequest request) {
        String trimmedName = request.name().trim();
        if (categoryRepository.existsAccessibleDuplicate(userId, request.type(), trimmedName)) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "CATEGORY_ALREADY_EXISTS",
                    "A category with this name already exists for " + request.type() + "."
            );
        }

        try {
            Category saved = categoryRepository.saveAndFlush(
                    Category.customFor(userId, trimmedName, request.type())
            );
            return CategoryResponse.from(saved);
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "CATEGORY_ALREADY_EXISTS",
                    "A category with this name already exists for " + request.type() + "."
            );
        }
    }

    @Transactional
    public CategoryResponse updateCustomCategory(
            UUID userId,
            UUID categoryId,
            UpdateCategoryRequest request
    ) {
        Category category = categoryRepository.findAccessibleByIdAndUserId(categoryId, userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "CATEGORY_NOT_FOUND",
                        "Category was not found."
                ));

        if (category.isSystem()) {
            throw new ApiException(
                    HttpStatus.FORBIDDEN,
                    "SYSTEM_CATEGORY_IMMUTABLE",
                    "Default system categories cannot be modified."
            );
        }

        String trimmedName = request.name().trim();
        if (categoryRepository.existsAccessibleDuplicateExcluding(
                userId,
                category.getType(),
                trimmedName,
                categoryId
        )) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "CATEGORY_ALREADY_EXISTS",
                    "A category with this name already exists for " + category.getType() + "."
            );
        }

        category.setName(trimmedName);
        try {
            return CategoryResponse.from(categoryRepository.saveAndFlush(category));
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "CATEGORY_ALREADY_EXISTS",
                    "A category with this name already exists for " + category.getType() + "."
            );
        }
    }

    @Transactional
    public void deleteCustomCategory(UUID userId, UUID categoryId) {
        Category category = categoryRepository.findAccessibleByIdAndUserId(categoryId, userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "CATEGORY_NOT_FOUND",
                        "Category was not found."
                ));

        if (category.isSystem()) {
            throw new ApiException(
                    HttpStatus.FORBIDDEN,
                    "SYSTEM_CATEGORY_IMMUTABLE",
                    "Default system categories cannot be deleted."
            );
        }

        try {
            categoryRepository.delete(category);
            categoryRepository.flush();
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "CATEGORY_IN_USE",
                    "This category cannot be deleted because it is used by existing transactions."
            );
        }
    }
}
