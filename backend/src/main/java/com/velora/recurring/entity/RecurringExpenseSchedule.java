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
@Table(name = "recurring_expense_schedules")
public class RecurringExpenseSchedule {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Enumerated(EnumType.STRING)
    @Column(name = "kind", nullable = false, length = 16, updatable = false)
    private RecurringExpenseKind kind;

    @Column(name = "name", nullable = false, length = 120)
    private String name;

    @Column(name = "merchant_or_lender", length = 120)
    private String merchantOrLender;

    @Column(name = "amount", nullable = false, precision = 19, scale = 2)
    private BigDecimal amount;

    @Column(name = "category_id", nullable = false)
    private UUID categoryId;

    @Enumerated(EnumType.STRING)
    @Column(name = "frequency", nullable = false, length = 16)
    private RecurrenceFrequency frequency;

    @Column(name = "expected_day_of_month", nullable = false)
    private int expectedDayOfMonth;

    @Column(name = "billing_month")
    private Integer billingMonth;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_method", nullable = false, length = 32)
    private PaymentMethod paymentMethod;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "end_date")
    private LocalDate endDate;

    @Column(name = "total_installments")
    private Integer totalInstallments;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 16)
    private RecurringScheduleStatus status;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected RecurringExpenseSchedule() {
    }

    public RecurringExpenseSchedule(
            UUID userId,
            RecurringExpenseKind kind,
            String name,
            String merchantOrLender,
            BigDecimal amount,
            UUID categoryId,
            RecurrenceFrequency frequency,
            int expectedDayOfMonth,
            Integer billingMonth,
            PaymentMethod paymentMethod,
            LocalDate startDate,
            LocalDate endDate,
            Integer totalInstallments
    ) {
        this.userId = userId;
        this.kind = kind;
        this.name = name.trim();
        this.merchantOrLender = Transaction.normalizeOptionalText(merchantOrLender);
        this.amount = Transaction.normalizeMoney(amount);
        this.categoryId = categoryId;
        this.frequency = frequency;
        this.expectedDayOfMonth = expectedDayOfMonth;
        this.billingMonth = billingMonth;
        this.paymentMethod = paymentMethod != null ? paymentMethod : PaymentMethod.UPI;
        this.startDate = startDate;
        this.endDate = endDate;
        this.totalInstallments = totalInstallments;
        this.status = RecurringScheduleStatus.ACTIVE;
    }

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        this.name = this.name.trim();
        this.merchantOrLender = Transaction.normalizeOptionalText(this.merchantOrLender);
        this.amount = Transaction.normalizeMoney(this.amount);
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.name = this.name.trim();
        this.merchantOrLender = Transaction.normalizeOptionalText(this.merchantOrLender);
        this.amount = Transaction.normalizeMoney(this.amount);
        this.updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public RecurringExpenseKind getKind() {
        return kind;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name.trim();
    }

    public String getMerchantOrLender() {
        return merchantOrLender;
    }

    public void setMerchantOrLender(String merchantOrLender) {
        this.merchantOrLender = Transaction.normalizeOptionalText(merchantOrLender);
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = Transaction.normalizeMoney(amount);
    }

    public UUID getCategoryId() {
        return categoryId;
    }

    public void setCategoryId(UUID categoryId) {
        this.categoryId = categoryId;
    }

    public RecurrenceFrequency getFrequency() {
        return frequency;
    }

    public void setFrequency(RecurrenceFrequency frequency) {
        this.frequency = frequency;
    }

    public int getExpectedDayOfMonth() {
        return expectedDayOfMonth;
    }

    public void setExpectedDayOfMonth(int expectedDayOfMonth) {
        this.expectedDayOfMonth = expectedDayOfMonth;
    }

    public Integer getBillingMonth() {
        return billingMonth;
    }

    public void setBillingMonth(Integer billingMonth) {
        this.billingMonth = billingMonth;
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

    public Integer getTotalInstallments() {
        return totalInstallments;
    }

    public void setTotalInstallments(Integer totalInstallments) {
        this.totalInstallments = totalInstallments;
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
