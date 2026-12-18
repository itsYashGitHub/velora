package com.velora.common.health;

import java.time.Instant;

public record HealthResponse(
        String service,
        String status,
        DatabaseHealth database,
        String version,
        String environment,
        Instant timestamp
) {
    public record DatabaseHealth(String status, String engine) {
    }
}
