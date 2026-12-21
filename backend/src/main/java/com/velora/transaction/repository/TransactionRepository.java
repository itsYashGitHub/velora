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
}
