package com.velora.recurring.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "recurring_occurrences")
public class RecurringOccurrence {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Enumerated(EnumType.STRING)
    @Column(name = "source_type", nullable = false, length = 24, updatable = false)
    private RecurringSourceType sourceType;

    @Column(name = "schedule_id", nullable = false, updatable = false)
    private UUID scheduleId;

    @Column(name = "occurrence_date", nullable = false, updatable = false)
    private LocalDate occurrenceDate;

    @Column(name = "generated_transaction_id")
    private UUID generatedTransactionId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected RecurringOccurrence() {
    }

    public RecurringOccurrence(
            UUID userId,
            RecurringSourceType sourceType,
            UUID scheduleId,
            LocalDate occurrenceDate
    ) {
        this.userId = userId;
        this.sourceType = sourceType;
        this.scheduleId = scheduleId;
        this.occurrenceDate = occurrenceDate;
    }

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public UUID getUserId() {
        return userId;
    }

    public RecurringSourceType getSourceType() {
        return sourceType;
    }

    public UUID getScheduleId() {
        return scheduleId;
    }

    public LocalDate getOccurrenceDate() {
        return occurrenceDate;
    }

    public UUID getGeneratedTransactionId() {
        return generatedTransactionId;
    }

    public void setGeneratedTransactionId(UUID generatedTransactionId) {
        this.generatedTransactionId = generatedTransactionId;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
