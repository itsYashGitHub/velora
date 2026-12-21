package com.velora.transaction.entity;

import com.velora.category.entity.TransactionType;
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
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "transactions")
public class Transaction {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Enumerated(EnumType.STRING)
    @Column(name = "type", nullable = false, length = 16)
    private TransactionType type;

    @Column(name = "amount", nullable = false, precision = 19, scale = 2)
    private BigDecimal amount;

    @Column(name = "description", nullable = false, length = 160)
    private String description;

    @Column(name = "category_id", nullable = false)
    private UUID categoryId;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_method", nullable = false, length = 32)
    private PaymentMethod paymentMethod;

    @Column(name = "merchant_or_payee", length = 120)
    private String merchantOrPayee;

    @Column(name = "transaction_date", nullable = false)
    private LocalDate transactionDate;

    @Column(name = "notes", length = 500)
    private String notes;

    @Column(name = "recurring_source_type", length = 24)
    private String recurringSourceType;

    @Column(name = "recurring_source_id")
    private UUID recurringSourceId;

    @Column(name = "recurring_occurrence_id")
    private UUID recurringOccurrenceId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Transaction() {
    }

    public Transaction(
            UUID userId,
            TransactionType type,
            BigDecimal amount,
            String description,
            UUID categoryId,
            PaymentMethod paymentMethod,
            String merchantOrPayee,
            LocalDate transactionDate,
            String notes
    ) {
        this.userId = userId;
        this.type = type;
        this.amount = normalizeMoney(amount);
        this.description = description.trim();
        this.categoryId = categoryId;
        this.paymentMethod = paymentMethod;
        this.merchantOrPayee = normalizeOptionalText(merchantOrPayee);
        this.transactionDate = transactionDate;
        this.notes = normalizeOptionalText(notes);
    }

    public static Transaction generatedFromRecurring(
            UUID userId,
            TransactionType type,
            BigDecimal amount,
            String description,
            UUID categoryId,
            PaymentMethod paymentMethod,
            String merchantOrPayee,
            LocalDate transactionDate,
            String notes,
            String recurringSourceType,
            UUID recurringSourceId,
            UUID recurringOccurrenceId
    ) {
        Transaction tx = new Transaction(
                userId,
                type,
                amount,
                description,
                categoryId,
                paymentMethod,
                merchantOrPayee,
                transactionDate,
                notes
        );
        tx.recurringSourceType = recurringSourceType;
        tx.recurringSourceId = recurringSourceId;
        tx.recurringOccurrenceId = recurringOccurrenceId;
        return tx;
    }

    public static BigDecimal normalizeMoney(BigDecimal value) {
        return value.setScale(2, RoundingMode.HALF_UP);
    }

    public static String normalizeOptionalText(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        this.amount = normalizeMoney(this.amount);
        this.description = this.description.trim();
        this.merchantOrPayee = normalizeOptionalText(this.merchantOrPayee);
        this.notes = normalizeOptionalText(this.notes);
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.amount = normalizeMoney(this.amount);
        this.description = this.description.trim();
        this.merchantOrPayee = normalizeOptionalText(this.merchantOrPayee);
        this.notes = normalizeOptionalText(this.notes);
        this.updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public TransactionType getType() {
        return type;
    }

    public void setType(TransactionType type) {
        this.type = type;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = normalizeMoney(amount);
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description.trim();
    }

    public UUID getCategoryId() {
        return categoryId;
    }

    public void setCategoryId(UUID categoryId) {
        this.categoryId = categoryId;
    }

    public PaymentMethod getPaymentMethod() {
        return paymentMethod;
    }

    public void setPaymentMethod(PaymentMethod paymentMethod) {
        this.paymentMethod = paymentMethod;
    }

    public String getMerchantOrPayee() {
        return merchantOrPayee;
    }

    public void setMerchantOrPayee(String merchantOrPayee) {
        this.merchantOrPayee = normalizeOptionalText(merchantOrPayee);
    }

    public LocalDate getTransactionDate() {
        return transactionDate;
    }

    public void setTransactionDate(LocalDate transactionDate) {
        this.transactionDate = transactionDate;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = normalizeOptionalText(notes);
    }

    public String getRecurringSourceType() {
        return recurringSourceType;
    }

    public UUID getRecurringSourceId() {
        return recurringSourceId;
    }

    public UUID getRecurringOccurrenceId() {
        return recurringOccurrenceId;
    }

    public boolean isRecurring() {
        return recurringSourceType != null && recurringSourceId != null;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
