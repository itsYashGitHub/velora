package com.velora.transaction.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.velora.category.entity.TransactionType;
import com.velora.category.service.CategoryService;
import com.velora.common.api.PagedResponse;
import com.velora.common.exception.ApiException;
import com.velora.transaction.dto.CreateTransactionRequest;
import com.velora.transaction.dto.TransactionResponse;
import com.velora.transaction.entity.PaymentMethod;
import com.velora.transaction.entity.Transaction;
import com.velora.transaction.repository.TransactionRepository;
import com.velora.user.entity.User;
import com.velora.user.service.UserService;
import java.lang.reflect.Field;
import java.math.BigDecimal;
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
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;

@ExtendWith(MockitoExtension.class)
class TransactionServiceTest {

    @Mock
    private TransactionRepository transactionRepository;

    @Mock
    private CategoryService categoryService;

    @Mock
    private FinancialProfileService financialProfileService;

    @Mock
    private UserService userService;

    @InjectMocks
    private TransactionService transactionService;

    @Test
    void rejectsCrossUserTransactionLookup() {
        UUID userA = UUID.randomUUID();
        UUID txOwnedByUserB = UUID.randomUUID();
        when(userService.findActiveUserById(userA)).thenReturn(new User("A", "a@example.com", "h"));
        when(transactionRepository.findByIdAndUserId(txOwnedByUserB, userA)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> transactionService.getTransaction(userA, txOwnedByUserB))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
    }

    @Test
    void rejectsInvertedDateRangeAndUnsupportedSortField() {
        UUID userId = UUID.randomUUID();
        when(userService.findActiveUserById(userId)).thenReturn(new User("A", "a@example.com", "h"));

        assertThatThrownBy(() -> transactionService.listTransactions(
                userId, null, null, null,
                LocalDate.of(2026, 12, 20), LocalDate.of(2026, 12, 1),
                0, 20, "transactionDate", "desc"))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("INVALID_DATE_RANGE"));

        assertThatThrownBy(() -> transactionService.listTransactions(
                userId, null, null, null, null, null,
                0, 20, "passwordHash", "desc"))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("INVALID_SORT_FIELD"));
    }

    @Test
    void rejectsCategoryTypeMismatchWhenCreatingTransaction() {
        UUID userId = UUID.randomUUID();
        UUID incomeCategoryId = UUID.randomUUID();
        when(userService.findActiveUserById(userId)).thenReturn(new User("A", "a@example.com", "h"));
        when(categoryService.requireAccessibleCategoryForType(userId, incomeCategoryId, TransactionType.EXPENSE))
                .thenThrow(new ApiException(HttpStatus.BAD_REQUEST, "CATEGORY_TYPE_MISMATCH", "Mismatch"));

        assertThatThrownBy(() -> transactionService.createTransaction(userId, new CreateTransactionRequest(
                TransactionType.EXPENSE,
                new BigDecimal("100.00"),
                "Lunch",
                incomeCategoryId,
                PaymentMethod.UPI,
                null,
                LocalDate.of(2026, 12, 5),
                null
        )))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("CATEGORY_TYPE_MISMATCH"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void mapsPagedTransactionsWithCategoryNameAndBalanceFlag() {
        UUID userId = UUID.randomUUID();
        UUID catId = UUID.randomUUID();
        Transaction tx = new Transaction(
                userId,
                TransactionType.EXPENSE,
                new BigDecimal("499.50"),
                "Coffee beans",
                catId,
                PaymentMethod.UPI,
                "Roastery",
                LocalDate.of(2026, 12, 10),
                null
        );
        setId(tx, UUID.randomUUID());

        when(userService.findActiveUserById(userId)).thenReturn(new User("A", "a@example.com", "h"));
        when(transactionRepository.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(tx)));
        when(categoryService.getCategoryNamesByIds(eqUser(userId), eqSetContaining(catId)))
                .thenReturn(Map.of(catId, "Food & Dining"));
        when(financialProfileService.findOpeningBalanceDate(userId))
                .thenReturn(Optional.of(LocalDate.of(2026, 12, 1)));

        PagedResponse<TransactionResponse> page = transactionService.listTransactions(
                userId, TransactionType.EXPENSE, catId, PaymentMethod.UPI,
                LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31),
                0, 20, "transactionDate", "desc"
        );

        assertThat(page.items()).hasSize(1);
        assertThat(page.items().get(0).amount()).isEqualByComparingTo("499.50");
        assertThat(page.items().get(0).categoryName()).isEqualTo("Food & Dining");
        assertThat(page.items().get(0).includedInBalance()).isTrue();
    }

    private UUID eqUser(UUID userId) {
        return userId;
    }

    private java.util.Collection<UUID> eqSetContaining(UUID id) {
        return java.util.Set.of(id);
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
