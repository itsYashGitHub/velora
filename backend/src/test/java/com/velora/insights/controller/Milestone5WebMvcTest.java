package com.velora.insights.controller;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.velora.auth.config.JwtConfig;
import com.velora.common.config.SecurityConfig;
import com.velora.common.exception.GlobalExceptionHandler;
import com.velora.insights.dto.BalanceProjectionResponse;
import com.velora.insights.service.BalanceProjectionService;
import com.velora.insights.service.BudgetAlertService;
import com.velora.insights.service.FinancialHealthService;
import com.velora.insights.service.SpendingInsightService;
import com.velora.notification.controller.NotificationController;
import com.velora.notification.dto.NotificationResponse;
import com.velora.notification.entity.NotificationSeverity;
import com.velora.notification.entity.NotificationStatus;
import com.velora.notification.entity.NotificationType;
import com.velora.notification.service.NotificationService;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(
        controllers = {InsightsController.class, NotificationController.class},
        excludeAutoConfiguration = UserDetailsServiceAutoConfiguration.class
)
@Import({SecurityConfig.class, JwtConfig.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = {
        "velora.security.jwt.secret=test-only-jwt-signing-secret-minimum-32-bytes-long",
        "velora.security.jwt.issuer=velora-api-test",
        "velora.security.refresh-cookie.secure=true",
        "velora.security.refresh-cookie.same-site=Lax"
})
class Milestone5WebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtEncoder jwtEncoder;

    @MockBean
    private SpendingInsightService spendingInsightService;

    @MockBean
    private BalanceProjectionService balanceProjectionService;

    @MockBean
    private FinancialHealthService financialHealthService;

    @MockBean
    private NotificationService notificationService;

    @MockBean
    private BudgetAlertService budgetAlertService;

    @Test
    void milestone5EndpointsRequireAuthentication() throws Exception {
        mockMvc.perform(get("/api/v1/insights")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/insights/spending")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/insights/projection")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/insights/financial-health")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/notifications")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/notifications/unread-count")).andExpect(status().isUnauthorized());
    }

    @Test
    void projectionSerializesExactDecimalStrings() throws Exception {
        UUID userId = UUID.randomUUID();
        String token = mintJwt(userId);
        when(balanceProjectionService.getBalanceProjection(userId, "2026-12"))
                .thenReturn(new BalanceProjectionResponse(
                        "AVAILABLE", "2026-12", LocalDate.of(2026, 12, 16),
                        16, 15, "INR",
                        new BigDecimal("30000.00"),
                        new BigDecimal("40000.00"),
                        new BigDecimal("10000.00"),
                        new BigDecimal("12000.00"),
                        new BigDecimal("48000.00"),
                        new BigDecimal("800.00"),
                        2, 12L, List.of(), List.of(),
                        "Formula", BalanceProjectionResponse.DEFAULT_DISCLAIMER, "Estimated"
                ));

        mockMvc.perform(get("/api/v1/insights/projection?yearMonth=2026-12")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.projectedMonthEndBalance").value("48000.00"))
                .andExpect(jsonPath("$.data.expectedRemainingIncome").value("40000.00"));
    }

    @Test
    void markNotificationReadAndUnreadCountWork() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID notifId = UUID.randomUUID();
        String token = mintJwt(userId);

        when(notificationService.getUnreadCount(userId)).thenReturn(3L);
        when(notificationService.markAsRead(userId, notifId)).thenReturn(new NotificationResponse(
                notifId, NotificationType.BUDGET_WARNING, "80%", "Used 80%",
                NotificationSeverity.WARNING, NotificationStatus.READ,
                "MONTHLY_BUDGET", null, Instant.now(), Instant.now(), null
        ));

        mockMvc.perform(get("/api/v1/notifications/unread-count")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.unreadCount").value(3));

        mockMvc.perform(patch("/api/v1/notifications/" + notifId + "/read")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("READ"));
    }

    private String mintJwt(UUID userId) {
        Instant now = Instant.now();
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("velora-api-test")
                .issuedAt(now)
                .expiresAt(now.plusSeconds(900))
                .subject(userId.toString())
                .claim("email", "user@example.com")
                .build();
        return jwtEncoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }
}
