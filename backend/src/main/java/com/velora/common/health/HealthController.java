package com.velora.common.health;

import com.velora.common.api.ApiError;
import com.velora.common.api.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/health")
@Tag(name = "System", description = "System health and readiness endpoints")
public class HealthController {

    private final HealthService healthService;

    public HealthController(HealthService healthService) {
        this.healthService = healthService;
    }

    @GetMapping
    @Operation(summary = "Check API and PostgreSQL database connectivity")
    public ResponseEntity<ApiResponse<HealthResponse>> getHealth(HttpServletRequest request) {
        HealthResponse health = healthService.checkHealth();
        if (!"UP".equals(health.status())) {
            ApiError error = ApiError.of(
                    "DATABASE_UNAVAILABLE",
                    "Backend is running, but PostgreSQL connectivity is degraded."
            );
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(ApiResponse.fail(error, request.getRequestURI()));
        }

        return ResponseEntity.ok(ApiResponse.ok(health, request.getRequestURI()));
    }
}
