package com.velora.auth.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.velora.user.dto.UserProfileResponse;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record AuthResponse(
        String accessToken,
        String tokenType,
        long expiresIn,
        String refreshToken,
        Long refreshExpiresIn,
        UserProfileResponse user
) {
    public static AuthResponse forWeb(
            String accessToken,
            long expiresIn,
            UserProfileResponse user
    ) {
        return new AuthResponse(accessToken, "Bearer", expiresIn, null, null, user);
    }

    public static AuthResponse forMobile(
            String accessToken,
            long expiresIn,
            String refreshToken,
            long refreshExpiresIn,
            UserProfileResponse user
    ) {
        return new AuthResponse(accessToken, "Bearer", expiresIn, refreshToken, refreshExpiresIn, user);
    }
}
