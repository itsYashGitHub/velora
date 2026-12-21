package com.velora.recurring.entity;

import com.velora.transaction.entity.PaymentMethod;
import com.velora.transaction.entity.Transaction;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "recurring_income_schedules")
public class RecurringIncomeSchedule {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Column(name = "name", nullable = false, length = 120)
    private String name;

    @Column(name = "expected_amount", nullable = false, precision = 19, scale = 2)
    private BigDecimal expectedAmount;

    @Column(name = "category_id", nullable = false)
    private UUID categoryId;

    @Column(name = "expected_day_of_month", nullable = false)
    private int expectedDayOfMonth;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_method", nullable = false, length = 32)
    private PaymentMethod paymentMethod;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "end_date")
    private LocalDate endDate;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 16)
    private RecurringScheduleStatus status;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected RecurringIncomeSchedule() {
    }

    public RecurringIncomeSchedule(
            UUID userId,
            String name,
            BigDecimal expectedAmount,
            UUID categoryId,
            int expectedDayOfMonth,
            PaymentMethod paymentMethod,
            LocalDate startDate,
            LocalDate endDate
    ) {
        this.userId = userId;
        this.name = name.trim();
        this.expectedAmount = Transaction.normalizeMoney(expectedAmount);
        this.categoryId = categoryId;
        this.expectedDayOfMonth = expectedDayOfMonth;
        this.paymentMethod = paymentMethod != null ? paymentMethod : PaymentMethod.BANK_TRANSFER;
        this.startDate = startDate;
        this.endDate = endDate;
        this.status = RecurringScheduleStatus.ACTIVE;
    }

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        this.name = this.name.trim();
        this.expectedAmount = Transaction.normalizeMoney(this.expectedAmount);
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.name = this.name.trim();
        this.expectedAmount = Transaction.normalizeMoney(this.expectedAmount);
        this.updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name.trim();
    }

    public BigDecimal getExpectedAmount() {
        return expectedAmount;
    }

    public void setExpectedAmount(BigDecimal expectedAmount) {
        this.expectedAmount = Transaction.normalizeMoney(expectedAmount);
    }

    public UUID getCategoryId() {
        return categoryId;
    }

    public void setCategoryId(UUID categoryId) {
        this.categoryId = categoryId;
    }

    public int getExpectedDayOfMonth() {
        return expectedDayOfMonth;
    }

    public void setExpectedDayOfMonth(int expectedDayOfMonth) {
        this.expectedDayOfMonth = expectedDayOfMonth;
    }

    public PaymentMethod getPaymentMethod() {
        return paymentMethod;
    }

    public void setPaymentMethod(PaymentMethod paymentMethod) {
        this.paymentMethod = paymentMethod;
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public void setStartDate(LocalDate startDate) {
        this.startDate = startDate;
    }

    public LocalDate getEndDate() {
        return endDate;
    }

    public void setEndDate(LocalDate endDate) {
        this.endDate = endDate;
    }

    public RecurringScheduleStatus getStatus() {
        return status;
    }

    public void setStatus(RecurringScheduleStatus status) {
        this.status = status;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
