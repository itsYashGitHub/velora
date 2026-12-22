package com.velora.ai.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "ai_monthly_reviews")
public class AiMonthlyReview {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "year_month", nullable = false, length = 7, updatable = false)
    private String yearMonth;

    @Column(name = "data_fingerprint", nullable = false, length = 64)
    private String dataFingerprint;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "summary_json", nullable = false, columnDefinition = "jsonb")
    private String summaryJson;

    @Column(name = "narrative", nullable = false, columnDefinition = "text")
    private String narrative;

    @Column(name = "provider_used", nullable = false, length = 64)
    private String providerUsed;

    @Column(name = "generated_at", nullable = false)
    private Instant generatedAt;

    protected AiMonthlyReview() {
    }

    public AiMonthlyReview(
            UUID userId,
            String yearMonth,
            String dataFingerprint,
            String summaryJson,
            String narrative,
            String providerUsed
    ) {
        this.userId = userId;
        this.yearMonth = yearMonth.trim();
        this.dataFingerprint = dataFingerprint;
        this.summaryJson = summaryJson;
        this.narrative = narrative;
        this.providerUsed = providerUsed;
    }

    @PrePersist
    @PreUpdate
    void touch() {
        this.generatedAt = Instant.now();
    }

    public void update(String dataFingerprint, String summaryJson, String narrative, String providerUsed) {
        this.dataFingerprint = dataFingerprint;
        this.summaryJson = summaryJson;
        this.narrative = narrative;
        this.providerUsed = providerUsed;
        this.generatedAt = Instant.now();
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

    public String getDataFingerprint() {
        return dataFingerprint;
    }

    public String getSummaryJson() {
        return summaryJson;
    }

    public String getNarrative() {
        return narrative;
    }

    public String getProviderUsed() {
        return providerUsed;
    }

    public Instant getGeneratedAt() {
        return generatedAt;
    }
}
