package com.velora.transaction.repository;

import com.velora.category.entity.TransactionType;
import com.velora.transaction.entity.Transaction;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TransactionRepository extends JpaRepository<Transaction, UUID>, JpaSpecificationExecutor<Transaction> {

    Optional<Transaction> findByIdAndUserId(UUID id, UUID userId);

    @Query("""
            SELECT new com.velora.transaction.repository.TypeAggregate(
                t.type,
                SUM(t.amount),
                COUNT(t)
            )
            FROM Transaction t
            WHERE t.userId = :userId
              AND t.transactionDate >= :openingBalanceDate
            GROUP BY t.type
            """)
    List<TypeAggregate> aggregateEligibleTotalsByType(
            @Param("userId") UUID userId,
            @Param("openingBalanceDate") LocalDate openingBalanceDate
    );

    @Query("""
            SELECT new com.velora.transaction.repository.TypeAggregate(
                t.type,
                SUM(t.amount),
                COUNT(t)
            )
            FROM Transaction t
            WHERE t.userId = :userId
              AND t.transactionDate >= :fromDate
              AND t.transactionDate <= :toDate
            GROUP BY t.type
            """)
    List<TypeAggregate> aggregateTotalsByTypeInDateRange(
            @Param("userId") UUID userId,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query("""
            SELECT new com.velora.transaction.repository.CategorySpendAggregate(
                t.categoryId,
                SUM(t.amount)
            )
            FROM Transaction t
            WHERE t.userId = :userId
              AND t.type = :type
              AND t.transactionDate >= :fromDate
              AND t.transactionDate <= :toDate
            GROUP BY t.categoryId
            ORDER BY SUM(t.amount) DESC
            """)
    List<CategorySpendAggregate> aggregateTotalsByCategoryInDateRange(
            @Param("userId") UUID userId,
            @Param("type") TransactionType type,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query("""
            SELECT new com.velora.transaction.repository.MonthlyTypeAggregate(
                EXTRACT(YEAR FROM t.transactionDate),
                EXTRACT(MONTH FROM t.transactionDate),
                t.type,
                SUM(t.amount)
            )
            FROM Transaction t
            WHERE t.userId = :userId
              AND t.transactionDate >= :fromDate
              AND t.transactionDate <= :toDate
            GROUP BY EXTRACT(YEAR FROM t.transactionDate), EXTRACT(MONTH FROM t.transactionDate), t.type
            ORDER BY EXTRACT(YEAR FROM t.transactionDate), EXTRACT(MONTH FROM t.transactionDate)
            """)
    List<MonthlyTypeAggregate> aggregateMonthlyTotalsInDateRange(
            @Param("userId") UUID userId,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query("""
            SELECT new com.velora.transaction.repository.TypeAggregate(
                t.type,
                SUM(t.amount),
                COUNT(t)
            )
            FROM Transaction t
            WHERE t.userId = :userId
              AND t.transactionDate >= :openingBalanceDate
              AND t.transactionDate <= :asOfDate
            GROUP BY t.type
            """)
    List<TypeAggregate> aggregateEligibleTotalsByTypeUpTo(
            @Param("userId") UUID userId,
            @Param("openingBalanceDate") LocalDate openingBalanceDate,
            @Param("asOfDate") LocalDate asOfDate
    );

    @Query("""
            SELECT new com.velora.transaction.repository.MonthlyCategorySpendAggregate(
                EXTRACT(YEAR FROM t.transactionDate),
                EXTRACT(MONTH FROM t.transactionDate),
                t.categoryId,
                SUM(t.amount),
                COUNT(t)
            )
            FROM Transaction t
            WHERE t.userId = :userId
              AND t.type = :type
              AND t.transactionDate >= :fromDate
              AND t.transactionDate <= :toDate
            GROUP BY EXTRACT(YEAR FROM t.transactionDate), EXTRACT(MONTH FROM t.transactionDate), t.categoryId
            """)
    List<MonthlyCategorySpendAggregate> aggregateMonthlyCategoryTotalsInDateRange(
            @Param("userId") UUID userId,
            @Param("type") TransactionType type,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query("""
            SELECT new com.velora.transaction.repository.DailyCategorySpendAggregate(
                t.categoryId,
                t.transactionDate,
                SUM(t.amount),
                COUNT(t)
            )
            FROM Transaction t
            WHERE t.userId = :userId
              AND t.type = :type
              AND t.transactionDate >= :fromDate
              AND t.transactionDate <= :toDate
            GROUP BY t.categoryId, t.transactionDate
            ORDER BY t.transactionDate DESC, SUM(t.amount) DESC
            """)
    List<DailyCategorySpendAggregate> aggregateDailyCategoryTotalsInDateRange(
            @Param("userId") UUID userId,
            @Param("type") TransactionType type,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query("""
            SELECT new com.velora.transaction.repository.MonthlyTypeAggregate(
                EXTRACT(YEAR FROM t.transactionDate),
                EXTRACT(MONTH FROM t.transactionDate),
                t.type,
                SUM(t.amount)
            )
            FROM Transaction t
            WHERE t.userId = :userId
              AND t.type = com.velora.category.entity.TransactionType.EXPENSE
              AND t.recurringSourceType IS NULL
              AND t.transactionDate >= :fromDate
              AND t.transactionDate <= :toDate
            GROUP BY EXTRACT(YEAR FROM t.transactionDate), EXTRACT(MONTH FROM t.transactionDate), t.type
            ORDER BY EXTRACT(YEAR FROM t.transactionDate), EXTRACT(MONTH FROM t.transactionDate)
            """)
    List<MonthlyTypeAggregate> aggregateNonRecurringMonthlyExpenses(
            @Param("userId") UUID userId,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query("""
            SELECT COUNT(t)
            FROM Transaction t
            WHERE t.userId = :userId
              AND t.type = com.velora.category.entity.TransactionType.EXPENSE
              AND t.recurringSourceType IS NULL
              AND t.transactionDate >= :fromDate
              AND t.transactionDate <= :toDate
            """)
    long countNonRecurringExpensesInDateRange(
            @Param("userId") UUID userId,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );
}
