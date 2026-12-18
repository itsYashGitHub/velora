package com.velora.user.dto;

import com.velora.user.entity.AccountStatus;
import java.time.Instant;
import java.util.UUID;

public record UserProfileResponse(
        UUID id,
        String fullName,
        String email,
        AccountStatus accountStatus,
        UserPreferencesResponse preferences,
        Instant createdAt,
        Instant updatedAt
) {
    public record UserPreferencesResponse(
            String preferredCurrency,
            String timezone
    ) {
    }
}
