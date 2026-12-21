package com.velora.transaction.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.velora.category.entity.Category;
import com.velora.category.entity.TransactionType;
import com.velora.category.service.CategoryService;
import com.velora.common.exception.ApiException;
import com.velora.transaction.dto.BalanceSummaryResponse;
import com.velora.transaction.dto.CreateFinancialProfileRequest;
import com.velora.transaction.dto.CreateTransactionRequest;
import com.velora.transaction.dto.FinancialProfileResponse;
import com.velora.transaction.dto.TransactionResponse;
import com.velora.transaction.dto.UpdateTransactionRequest;
import com.velora.transaction.entity.FinancialProfile;
import com.velora.transaction.entity.PaymentMethod;
import com.velora.transaction.entity.Transaction;
import com.velora.transaction.repository.FinancialProfileRepository;
import com.velora.transaction.repository.TransactionRepository;
import com.velora.transaction.repository.TypeAggregate;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.dto.UserProfileResponse.UserPreferencesResponse;
import com.velora.user.entity.AccountStatus;
import com.velora.user.entity.User;
import com.velora.user.service.UserService;
import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

@ExtendWith(MockitoExtension.class)
class FinancialProfileAndBalanceServiceTest {

    @Mock
    private FinancialProfileRepository financialProfileRepository;

    @Mock
    private TransactionRepository transactionRepository;

    @Mock
    private CategoryService categoryService;

    @Mock
    private UserService userService;

    @Test
    void createsAndRetrievesFinancialProfileScopedToUser() {
        FinancialProfileService service = new FinancialProfileService(
                financialProfileRepository, transactionRepository, userService);
        UUID userId = UUID.randomUUID();
        UUID otherUserId = UUID.randomUUID();
        LocalDate startDate = LocalDate.of(2026, 12, 1);

        when(userService.findActiveUserById(userId)).thenReturn(new User("Aarav", "aarav@example.com", "hash"));
        when(userService.findActiveUserById(otherUserId)).thenReturn(new User("Other", "other@example.com", "hash"));
        when(financialProfileRepository.existsByUserId(userId)).thenReturn(false);
        when(financialProfileRepository.saveAndFlush(any(FinancialProfile.class)))
                .thenAnswer(inv -> {
                    FinancialProfile profile = inv.getArgument(0);
                    setId(profile, UUID.randomUUID());
                    return profile;
                });

        FinancialProfileResponse created = service.createProfile(
                userId, new CreateFinancialProfileRequest(new BigDecimal("20000"), startDate));
        assertThat(created.openingBalance()).isEqualByComparingTo("20000.00");
        assertThat(created.openingBalanceDate()).isEqualTo(startDate);

        when(financialProfileRepository.findByUserId(otherUserId)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.getProfile(otherUserId))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
    }

    @Test
    void verifiesAllSevenTrackedBalanceScenariosWithRealDecimalState() {
        UUID userId = UUID.randomUUID();
        LocalDate openingDate = LocalDate.of(2026, 12, 1);
        FinancialProfile profile = new FinancialProfile(userId, new BigDecimal("20000.00"), openingDate);
        setId(profile, UUID.randomUUID());

        Map<UUID, Transaction> store = new LinkedHashMap<>();
        Category salaryCat = new Category(null, "Salary", TransactionType.INCOME, true);
        setId(salaryCat, UUID.randomUUID());
        Category foodCat = new Category(null, "Food & Dining", TransactionType.EXPENSE, true);
        setId(foodCat, UUID.randomUUID());

        when(userService.getCurrentUserProfile(userId)).thenReturn(sampleUserProfile(userId));
        when(userService.findActiveUserById(userId)).thenReturn(new User("Aarav", "aarav@example.com", "hash"));
        when(financialProfileRepository.findByUserId(userId)).thenReturn(Optional.of(profile));

        when(transactionRepository.saveAndFlush(any(Transaction.class))).thenAnswer(inv -> {
            Transaction tx = inv.getArgument(0);
            if (tx.getId() == null) {
                setId(tx, UUID.randomUUID());
            }
            store.put(tx.getId(), tx);
            return tx;
        });
        when(transactionRepository.findByIdAndUserId(any(UUID.class), any(UUID.class))).thenAnswer(inv -> {
            UUID txId = inv.getArgument(0);
            UUID ownerId = inv.getArgument(1);
            Transaction tx = store.get(txId);
            return (tx != null && tx.getUserId().equals(ownerId)) ? Optional.of(tx) : Optional.empty();
        });
        org.mockito.Mockito.doAnswer(inv -> {
            Transaction tx = inv.getArgument(0);
            store.remove(tx.getId());
            return null;
        }).when(transactionRepository).delete(any(Transaction.class));

        when(transactionRepository.aggregateEligibleTotalsByType(userId, openingDate))
                .thenAnswer(inv -> computeAggregates(store, userId, openingDate));

        when(categoryService.requireAccessibleCategoryForType(userId, salaryCat.getId(), TransactionType.INCOME))
                .thenReturn(salaryCat);
        when(categoryService.requireAccessibleCategoryForType(userId, foodCat.getId(), TransactionType.EXPENSE))
                .thenReturn(foodCat);

        FinancialProfileService balanceService = new FinancialProfileService(
                financialProfileRepository, transactionRepository, userService);
        TransactionService txService = new TransactionService(
                transactionRepository, categoryService, balanceService, userService);

        // Scenario 1: Opening balance ₹20,000 => tracked balance ₹20,000
        BalanceSummaryResponse s1 = balanceService.getBalanceSummary(userId);
        assertThat(s1.configured()).isTrue();
        assertThat(s1.trackedBalance()).isEqualByComparingTo("20000.00");

        // Scenario 2: Add ₹5,000 income => ₹25,000
        txService.createTransaction(userId, new CreateTransactionRequest(
                TransactionType.INCOME,
                new BigDecimal("5000.00"),
                "Freelance payout",
                salaryCat.getId(),
                PaymentMethod.BANK_TRANSFER,
                "Client",
                LocalDate.of(2026, 12, 2),
                null
        ));
        assertThat(balanceService.getBalanceSummary(userId).trackedBalance())
                .isEqualByComparingTo("25000.00");

        // Scenario 3: Add ₹2,000 expense => ₹23,000
        TransactionResponse expense = txService.createTransaction(userId, new CreateTransactionRequest(
                TransactionType.EXPENSE,
                new BigDecimal("2000.00"),
                "Team dinner",
                foodCat.getId(),
                PaymentMethod.CREDIT_CARD,
                "Restaurant",
                LocalDate.of(2026, 12, 3),
                "Credit card purchase"
        ));
        assertThat(expense.includedInBalance()).isTrue();
        assertThat(balanceService.getBalanceSummary(userId).trackedBalance())
                .isEqualByComparingTo("23000.00");

        // Scenario 4: Edit expense to ₹3,000 => ₹22,000
        txService.updateTransaction(userId, expense.id(), new UpdateTransactionRequest(
                null, new BigDecimal("3000.00"), null, null, null, null, null, null
        ));
        assertThat(balanceService.getBalanceSummary(userId).trackedBalance())
                .isEqualByComparingTo("22000.00");

        // Scenario 5: Delete expense => restored to ₹25,000
        txService.deleteTransaction(userId, expense.id());
        assertThat(balanceService.getBalanceSummary(userId).trackedBalance())
                .isEqualByComparingTo("25000.00");

        // Scenario 6: Expense dated BEFORE opening balance date does not change tracked balance
        TransactionResponse preOpening = txService.createTransaction(userId, new CreateTransactionRequest(
                TransactionType.EXPENSE,
                new BigDecimal("1500.00"),
                "Old lunch",
                foodCat.getId(),
                PaymentMethod.CASH,
                null,
                LocalDate.of(2026, 11, 30),
                null
        ));
        assertThat(preOpening.includedInBalance()).isFalse();
        assertThat(balanceService.getBalanceSummary(userId).trackedBalance())
                .isEqualByComparingTo("25000.00");

        // Scenario 7: Editing/deleting pre-opening expense keeps balance consistent at ₹25,000
        txService.updateTransaction(userId, preOpening.id(), new UpdateTransactionRequest(
                null, new BigDecimal("4000.00"), null, null, null, null, null, null
        ));
        assertThat(balanceService.getBalanceSummary(userId).trackedBalance())
                .isEqualByComparingTo("25000.00");
        txService.deleteTransaction(userId, preOpening.id());
        assertThat(balanceService.getBalanceSummary(userId).trackedBalance())
                .isEqualByComparingTo("25000.00");
    }

    @Test
    void returnsUnconfiguredSummaryWhenProfileMissing() {
        FinancialProfileService service = new FinancialProfileService(
                financialProfileRepository, transactionRepository, userService);
        UUID userId = UUID.randomUUID();
        when(userService.getCurrentUserProfile(userId)).thenReturn(sampleUserProfile(userId));
        when(financialProfileRepository.findByUserId(userId)).thenReturn(Optional.empty());

        BalanceSummaryResponse summary = service.getBalanceSummary(userId);
        assertThat(summary.configured()).isFalse();
        assertThat(summary.trackedBalance()).isEqualByComparingTo("0.00");
        assertThat(summary.openingBalanceDate()).isNull();
        assertThat(summary.disclaimer()).contains("credit-card");
    }

    private List<TypeAggregate> computeAggregates(
            Map<UUID, Transaction> store,
            UUID userId,
            LocalDate openingDate
    ) {
        BigDecimal income = BigDecimal.ZERO.setScale(2, RoundingMode.UNNECESSARY);
        long incomeCount = 0;
        BigDecimal expense = BigDecimal.ZERO.setScale(2, RoundingMode.UNNECESSARY);
        long expenseCount = 0;

        for (Transaction tx : store.values()) {
            if (!tx.getUserId().equals(userId) || tx.getTransactionDate().isBefore(openingDate)) {
                continue;
            }
            if (tx.getType() == TransactionType.INCOME) {
                income = income.add(tx.getAmount());
                incomeCount++;
            } else {
                expense = expense.add(tx.getAmount());
                expenseCount++;
            }
        }

        List<TypeAggregate> result = new ArrayList<>();
        if (incomeCount > 0) {
            result.add(new TypeAggregate(TransactionType.INCOME, income, incomeCount));
        }
        if (expenseCount > 0) {
            result.add(new TypeAggregate(TransactionType.EXPENSE, expense, expenseCount));
        }
        return result;
    }

    private UserProfileResponse sampleUserProfile(UUID userId) {
        Instant now = Instant.now();
        return new UserProfileResponse(
                userId,
                "Aarav Sharma",
                "aarav@example.com",
                AccountStatus.ACTIVE,
                new UserPreferencesResponse("INR", "Asia/Kolkata"),
                now,
                now
        );
    }

    private void setId(Object entity, UUID id) {
        try {
            Field idField = entity.getClass().getDeclaredField("id");
            idField.setAccessible(true);
            idField.set(entity, id);
        } catch (ReflectiveOperationException ex) {
            throw new RuntimeException(ex);
        }
    }
}
