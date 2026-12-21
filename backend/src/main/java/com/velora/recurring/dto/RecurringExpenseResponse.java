package com.velora.recurring.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import com.velora.recurring.entity.RecurrenceFrequency;
import com.velora.recurring.entity.RecurringExpenseKind;
import com.velora.recurring.entity.RecurringExpenseSchedule;
import com.velora.recurring.entity.RecurringScheduleStatus;
import com.velora.transaction.entity.PaymentMethod;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record RecurringExpenseResponse(
        UUID id,
        RecurringExpenseKind kind,
        String name,
        String merchantOrLender,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal amount,
        UUID categoryId,
        String categoryName,
        RecurrenceFrequency frequency,
        int expectedDayOfMonth,
        Integer billingMonth,
        PaymentMethod paymentMethod,
        LocalDate startDate,
        LocalDate endDate,
        Integer totalInstallments,
        int generatedCount,
        RecurringScheduleStatus status,
        LocalDate nextBillingDate,
        Instant createdAt,
        Instant updatedAt
) {
    public static RecurringExpenseResponse from(
            RecurringExpenseSchedule schedule,
            String categoryName,
            int generatedCount,
            LocalDate nextBillingDate
    ) {
        return new RecurringExpenseResponse(
                schedule.getId(),
                schedule.getKind(),
                schedule.getName(),
                schedule.getMerchantOrLender(),
                schedule.getAmount().setScale(2, RoundingMode.HALF_UP),
                schedule.getCategoryId(),
                categoryName,
                schedule.getFrequency(),
                schedule.getExpectedDayOfMonth(),
                schedule.getBillingMonth(),
                schedule.getPaymentMethod(),
                schedule.getStartDate(),
                schedule.getEndDate(),
                schedule.getTotalInstallments(),
                generatedCount,
                schedule.getStatus(),
                nextBillingDate,
                schedule.getCreatedAt(),
                schedule.getUpdatedAt()
        );
    }
}
