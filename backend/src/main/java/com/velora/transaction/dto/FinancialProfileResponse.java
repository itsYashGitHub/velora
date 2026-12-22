package com.velora.transaction.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import com.velora.transaction.entity.FinancialProfile;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record FinancialProfileResponse(
        UUID id,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal openingBalance,
        LocalDate openingBalanceDate,
        @JsonSerialize(using = ToStringSerializer.class) BigDecimal lowBalanceThreshold,
        Instant createdAt,
        Instant updatedAt
) {
    public static FinancialProfileResponse from(FinancialProfile profile) {
        return new FinancialProfileResponse(
                profile.getId(),
                profile.getOpeningBalance().setScale(2, RoundingMode.HALF_UP),
                profile.getOpeningBalanceDate(),
                profile.getLowBalanceThreshold() == null
                        ? null
                        : profile.getLowBalanceThreshold().setScale(2, RoundingMode.HALF_UP),
                profile.getCreatedAt(),
                profile.getUpdatedAt()
        );
    }
}
