package com.velora.common.api;

import java.time.Instant;

public record ApiResponse<T>(
        boolean success,
        T data,
        ApiError error,
        Instant timestamp,
        String path
) {
    public static <T> ApiResponse<T> ok(T data, String path) {
        return new ApiResponse<>(true, data, null, Instant.now(), path);
    }

    public static <T> ApiResponse<T> fail(ApiError error, String path) {
        return new ApiResponse<>(false, null, error, Instant.now(), path);
    }
}
