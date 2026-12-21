package com.velora.category.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.velora.category.dto.CategoryResponse;
import com.velora.category.dto.CreateCategoryRequest;
import com.velora.category.dto.UpdateCategoryRequest;
import com.velora.category.entity.Category;
import com.velora.category.entity.TransactionType;
import com.velora.category.repository.CategoryRepository;
import com.velora.common.exception.ApiException;
import java.lang.reflect.Field;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;

@ExtendWith(MockitoExtension.class)
class CategoryServiceTest {

    @Mock
    private CategoryRepository categoryRepository;

    @InjectMocks
    private CategoryService categoryService;

    @Test
    void listsDefaultAndCustomCategoriesByType() {
        UUID userId = UUID.randomUUID();
        Category sys = categoryWithId(null, "Food & Dining", TransactionType.EXPENSE, true);
        Category custom = categoryWithId(userId, "Pet Care", TransactionType.EXPENSE, false);
        when(categoryRepository.findAvailableByUserIdAndType(userId, TransactionType.EXPENSE))
                .thenReturn(List.of(sys, custom));

        List<CategoryResponse> result = categoryService.listCategories(userId, TransactionType.EXPENSE);

        assertThat(result).hasSize(2);
        assertThat(result).extracting(CategoryResponse::name).containsExactly("Food & Dining", "Pet Care");
        assertThat(result).extracting(CategoryResponse::isSystem).containsExactly(true, false);
    }

    @Test
    void rejectsMismatchedCategoryType() {
        UUID userId = UUID.randomUUID();
        Category salary = categoryWithId(null, "Salary", TransactionType.INCOME, true);
        when(categoryRepository.findAccessibleByIdAndUserId(salary.getId(), userId))
                .thenReturn(Optional.of(salary));

        assertThatThrownBy(() -> categoryService.requireAccessibleCategoryForType(
                userId, salary.getId(), TransactionType.EXPENSE))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(apiEx.getCode()).isEqualTo("CATEGORY_TYPE_MISMATCH");
                });
    }

    @Test
    void rejectsDuplicateCustomCategoryName() {
        UUID userId = UUID.randomUUID();
        when(categoryRepository.existsAccessibleDuplicate(userId, TransactionType.EXPENSE, "Coffee"))
                .thenReturn(true);

        assertThatThrownBy(() -> categoryService.createCustomCategory(
                userId, new CreateCategoryRequest(" Coffee ", TransactionType.EXPENSE)))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.CONFLICT));
    }

    @Test
    void rejectsModifyingOrDeletingSystemCategory() {
        UUID userId = UUID.randomUUID();
        Category sys = categoryWithId(null, "Rent", TransactionType.EXPENSE, true);
        when(categoryRepository.findAccessibleByIdAndUserId(sys.getId(), userId))
                .thenReturn(Optional.of(sys));

        assertThatThrownBy(() -> categoryService.updateCustomCategory(
                userId, sys.getId(), new UpdateCategoryRequest("Housing")))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(apiEx.getCode()).isEqualTo("SYSTEM_CATEGORY_IMMUTABLE");
                });

        assertThatThrownBy(() -> categoryService.deleteCustomCategory(userId, sys.getId()))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    @Test
    void isolatesOtherUsersCustomCategory() {
        UUID requesterId = UUID.randomUUID();
        UUID otherUsersCategoryId = UUID.randomUUID();
        when(categoryRepository.findAccessibleByIdAndUserId(otherUsersCategoryId, requesterId))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> categoryService.updateCustomCategory(
                requesterId, otherUsersCategoryId, new UpdateCategoryRequest("Hijack")))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
    }

    @Test
    void translatesForeignKeyConflictToCategoryInUse() {
        UUID userId = UUID.randomUUID();
        Category custom = categoryWithId(userId, "Hobbies", TransactionType.EXPENSE, false);
        when(categoryRepository.findAccessibleByIdAndUserId(custom.getId(), userId))
                .thenReturn(Optional.of(custom));
        doThrow(new DataIntegrityViolationException("fk violation")).when(categoryRepository).flush();

        assertThatThrownBy(() -> categoryService.deleteCustomCategory(userId, custom.getId()))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException apiEx = (ApiException) ex;
                    assertThat(apiEx.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(apiEx.getCode()).isEqualTo("CATEGORY_IN_USE");
                });
        verify(categoryRepository).delete(any(Category.class));
    }

    private Category categoryWithId(UUID userId, String name, TransactionType type, boolean system) {
        Category category = new Category(userId, name, type, system);
        try {
            Field idField = Category.class.getDeclaredField("id");
            idField.setAccessible(true);
            idField.set(category, UUID.randomUUID());
        } catch (ReflectiveOperationException ex) {
            throw new RuntimeException(ex);
        }
        return category;
    }
}
