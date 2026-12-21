package com.velora.budget.repository;

import com.velora.budget.entity.CategoryBudget;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CategoryBudgetRepository extends JpaRepository<CategoryBudget, UUID> {

    List<CategoryBudget> findByUserIdAndYearMonthOrderByCreatedAtAsc(UUID userId, String yearMonth);

    Optional<CategoryBudget> findByUserIdAndYearMonthAndCategoryId(UUID userId, String yearMonth, UUID categoryId);

    Optional<CategoryBudget> findByIdAndUserId(UUID id, UUID userId);
}
