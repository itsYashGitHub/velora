package com.velora.recurring.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import com.velora.recurring.entity.RecurringIncomeSchedule;
import com.velora.recurring.entity.RecurringScheduleStatus;
import com.velora.transaction.entity.PaymentMethod;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record RecurringIncomeResponse(
        UUID id,
        String name,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal expectedAmount,
        UUID categoryId,
        String categoryName,
        int expectedDayOfMonth,
        PaymentMethod paymentMethod,
        LocalDate startDate,
        LocalDate endDate,
        RecurringScheduleStatus status,
        int generatedCount,
        LocalDate nextExpectedDate,
        Instant createdAt,
        Instant updatedAt
) {
    public static RecurringIncomeResponse from(
            RecurringIncomeSchedule schedule,
            String categoryName,
            int generatedCount,
            LocalDate nextExpectedDate
    ) {
        return new RecurringIncomeResponse(
                schedule.getId(),
                schedule.getName(),
                schedule.getExpectedAmount().setScale(2, RoundingMode.HALF_UP),
                schedule.getCategoryId(),
                categoryName,
                schedule.getExpectedDayOfMonth(),
                schedule.getPaymentMethod(),
                schedule.getStartDate(),
                schedule.getEndDate(),
                schedule.getStatus(),
                generatedCount,
                nextExpectedDate,
                schedule.getCreatedAt(),
                schedule.getUpdatedAt()
        );
    }
}
