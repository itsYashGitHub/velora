package com.velora.budget.repository;

import com.velora.budget.entity.MonthlyBudget;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MonthlyBudgetRepository extends JpaRepository<MonthlyBudget, UUID> {

    Optional<MonthlyBudget> findByUserIdAndYearMonth(UUID userId, String yearMonth);

    List<MonthlyBudget> findByUserIdOrderByYearMonthDesc(UUID userId, Pageable pageable);
}
