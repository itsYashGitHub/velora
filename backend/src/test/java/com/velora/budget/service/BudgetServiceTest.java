package com.velora.budget.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.velora.budget.dto.CategoryBudgetProgressResponse;
import com.velora.budget.dto.MonthlyBudgetProgressResponse;
import com.velora.budget.dto.UpsertMonthlyBudgetRequest;
import com.velora.budget.entity.CategoryBudget;
import com.velora.budget.entity.MonthlyBudget;
import com.velora.budget.repository.CategoryBudgetRepository;
import com.velora.budget.repository.MonthlyBudgetRepository;
import com.velora.category.entity.TransactionType;
import com.velora.category.service.CategoryService;
import com.velora.transaction.repository.CategorySpendAggregate;
import com.velora.transaction.repository.TransactionRepository;
import com.velora.transaction.repository.TypeAggregate;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.dto.UserProfileResponse.UserPreferencesResponse;
import com.velora.user.entity.AccountStatus;
import com.velora.user.service.UserService;
import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class BudgetServiceTest {

    @Mock
    private MonthlyBudgetRepository monthlyBudgetRepository;

    @Mock
    private CategoryBudgetRepository categoryBudgetRepository;

    @Mock
    private TransactionRepository transactionRepository;

    @Mock
    private CategoryService categoryService;

    @Mock
    private UserService userService;

    @InjectMocks
    private BudgetService budgetService;

    @Test
    void computesNormalWarningAndExceededBudgetStatesWithoutCountingIncome() {
        UUID userId = UUID.randomUUID();
        MonthlyBudget decBudget = new MonthlyBudget(userId, "2026-12", new BigDecimal("25000.00"), true);
        setId(decBudget, UUID.randomUUID());

        when(userService.getCurrentUserProfile(userId)).thenReturn(sampleProfile(userId));
        when(monthlyBudgetRepository.findByUserIdAndYearMonth(userId, "2026-12"))
                .thenReturn(Optional.of(decBudget));

        // 14,500 spent + 40,000 income => income ignored => 58.00% NORMAL
        when(transactionRepository.aggregateTotalsByTypeInDateRange(
                userId, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31)))
                .thenReturn(List.of(
                        new TypeAggregate(TransactionType.INCOME, new BigDecimal("40000.00"), 1),
                        new TypeAggregate(TransactionType.EXPENSE, new BigDecimal("14500.00"), 3)
                ));

        MonthlyBudgetProgressResponse normal = budgetService.getMonthlyBudgetProgress(userId, "2026-12");
        assertThat(normal.spentAmount()).isEqualByComparingTo("14500.00");
        assertThat(normal.remainingAmount()).isEqualByComparingTo("10500.00");
        assertThat(normal.utilizationPercent()).isEqualByComparingTo("58.00");
        assertThat(normal.status()).isEqualTo("NORMAL");

        // 22,500 spent => 90.00% WARNING
        when(transactionRepository.aggregateTotalsByTypeInDateRange(
                userId, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31)))
                .thenReturn(List.of(new TypeAggregate(TransactionType.EXPENSE, new BigDecimal("22500.00"), 5)));
        assertThat(budgetService.getMonthlyBudgetProgress(userId, "2026-12").status()).isEqualTo("WARNING");

        // 27,000 spent => 108.00% EXCEEDED by 2,000.00
        when(transactionRepository.aggregateTotalsByTypeInDateRange(
                userId, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31)))
                .thenReturn(List.of(new TypeAggregate(TransactionType.EXPENSE, new BigDecimal("27000.00"), 6)));
        MonthlyBudgetProgressResponse exceeded = budgetService.getMonthlyBudgetProgress(userId, "2026-12");
        assertThat(exceeded.status()).isEqualTo("EXCEEDED");
        assertThat(exceeded.exceededAmount()).isEqualByComparingTo("2000.00");
    }

    @Test
    void editingCurrentMonthDoesNotAlterHistoricalBudgetRecord() {
        UUID userId = UUID.randomUUID();
        MonthlyBudget nov = new MonthlyBudget(userId, "2026-11", new BigDecimal("20000.00"), true);
        when(userService.getCurrentUserProfile(userId)).thenReturn(sampleProfile(userId));
        when(monthlyBudgetRepository.findByUserIdAndYearMonth(userId, "2026-12"))
                .thenReturn(Optional.empty());
        when(monthlyBudgetRepository.saveAndFlush(any(MonthlyBudget.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(transactionRepository.aggregateTotalsByTypeInDateRange(any(), any(), any()))
                .thenReturn(List.of());

        MonthlyBudgetProgressResponse decSaved = budgetService.upsertMonthlyBudget(
                userId, new UpsertMonthlyBudgetRequest("2026-12", new BigDecimal("30000.00"), true));

        assertThat(decSaved.budgetAmount()).isEqualByComparingTo("30000.00");
        assertThat(nov.getBudgetAmount()).isEqualByComparingTo("20000.00");
    }

    @Test
    void computesCategoryBudgetProgress() {
        UUID userId = UUID.randomUUID();
        UUID foodCatId = UUID.randomUUID();
        CategoryBudget foodBudget = new CategoryBudget(userId, "2026-12", foodCatId, new BigDecimal("5000.00"));
        setId(foodBudget, UUID.randomUUID());

        when(userService.getCurrentUserProfile(userId)).thenReturn(sampleProfile(userId));
        when(categoryBudgetRepository.findByUserIdAndYearMonthOrderByCreatedAtAsc(userId, "2026-12"))
                .thenReturn(List.of(foodBudget));
        when(categoryService.getCategoryNamesByIds(any(), any())).thenReturn(Map.of(foodCatId, "Food & Dining"));
        when(transactionRepository.aggregateTotalsByCategoryInDateRange(
                userId, TransactionType.EXPENSE, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31)))
                .thenReturn(List.of(new CategorySpendAggregate(foodCatId, new BigDecimal("6200.00"))));

        List<CategoryBudgetProgressResponse> list = budgetService.listCategoryBudgetProgress(userId, "2026-12");
        assertThat(list).hasSize(1);
        assertThat(list.get(0).status()).isEqualTo("EXCEEDED");
        assertThat(list.get(0).exceededAmount()).isEqualByComparingTo("1200.00");
        assertThat(list.get(0).utilizationPercent()).isEqualByComparingTo("124.00");
    }

    private UserProfileResponse sampleProfile(UUID userId) {
        Instant now = Instant.now();
        return new UserProfileResponse(
                userId, "Aarav", "aarav@example.com", AccountStatus.ACTIVE,
                new UserPreferencesResponse("INR", "Asia/Kolkata"), now, now);
    }

    private void setId(Object entity, UUID id) {
        try {
            Field f = entity.getClass().getDeclaredField("id");
            f.setAccessible(true);
            f.set(entity, id);
        } catch (ReflectiveOperationException ex) {
            throw new RuntimeException(ex);
        }
    }
}
