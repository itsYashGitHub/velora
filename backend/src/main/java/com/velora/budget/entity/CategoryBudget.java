package com.velora.budget.entity;

import com.velora.transaction.entity.Transaction;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "category_budgets")
public class CategoryBudget {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "year_month", nullable = false, length = 7, columnDefinition = "char(7)")
    private String yearMonth;

    @Column(name = "category_id", nullable = false)
    private UUID categoryId;

    @Column(name = "budget_amount", nullable = false, precision = 19, scale = 2)
    private BigDecimal budgetAmount;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected CategoryBudget() {
    }

    public CategoryBudget(UUID userId, String yearMonth, UUID categoryId, BigDecimal budgetAmount) {
        this.userId = userId;
        this.yearMonth = yearMonth;
        this.categoryId = categoryId;
        this.budgetAmount = Transaction.normalizeMoney(budgetAmount);
    }

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        this.budgetAmount = Transaction.normalizeMoney(this.budgetAmount);
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.budgetAmount = Transaction.normalizeMoney(this.budgetAmount);
        this.updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public String getYearMonth() {
        return yearMonth;
    }

    public UUID getCategoryId() {
        return categoryId;
    }

    public BigDecimal getBudgetAmount() {
        return budgetAmount;
    }

    public void setBudgetAmount(BigDecimal budgetAmount) {
        this.budgetAmount = Transaction.normalizeMoney(budgetAmount);
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
