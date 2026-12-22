package com.velora.auth.dto;

public record DemoStatusResponse(
        boolean enabled,
        String email,
        String fullName,
        boolean passwordLoginEnabled
) {
}
