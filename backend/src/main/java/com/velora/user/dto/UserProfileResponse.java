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
        Instant updatedAt,
        boolean isDemo
) {
    public UserProfileResponse(
            UUID id,
            String fullName,
            String email,
            AccountStatus accountStatus,
            UserPreferencesResponse preferences,
            Instant createdAt,
            Instant updatedAt
    ) {
        this(id, fullName, email, accountStatus, preferences, createdAt, updatedAt, false);
    }

    public record UserPreferencesResponse(
            String preferredCurrency,
            String timezone
    ) {
    }
}
