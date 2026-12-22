package com.velora.analytics.controller;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.velora.analytics.dto.MonthlyAnalyticsSummaryResponse;
import com.velora.analytics.service.AnalyticsService;
import com.velora.auth.config.JwtConfig;
import com.velora.budget.controller.BudgetController;
import com.velora.budget.dto.MonthlyBudgetProgressResponse;
import com.velora.budget.service.BudgetService;
import com.velora.common.config.SecurityConfig;
import com.velora.common.exception.GlobalExceptionHandler;
import com.velora.insights.service.BudgetAlertService;
import com.velora.recurring.controller.RecurringController;
import com.velora.recurring.service.RecurringGenerationService;
import com.velora.recurring.service.RecurringScheduleService;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(
        controllers = {RecurringController.class, BudgetController.class, AnalyticsController.class},
        excludeAutoConfiguration = UserDetailsServiceAutoConfiguration.class
)
@Import({SecurityConfig.class, JwtConfig.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = {
        "velora.security.jwt.secret=test-only-jwt-signing-secret-minimum-32-bytes-long",
        "velora.security.jwt.issuer=velora-api-test",
        "velora.security.refresh-cookie.secure=true",
        "velora.security.refresh-cookie.same-site=Lax"
})
class Milestone4WebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtEncoder jwtEncoder;

    @MockBean
    private RecurringScheduleService recurringScheduleService;

    @MockBean
    private RecurringGenerationService recurringGenerationService;

    @MockBean
    private BudgetService budgetService;

    @MockBean
    private AnalyticsService analyticsService;

    @MockBean
    private BudgetAlertService budgetAlertService;

    @Test
    void milestone4EndpointsRequireAuthentication() throws Exception {
        mockMvc.perform(get("/api/v1/recurring/income")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/recurring/expenses")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/recurring/upcoming")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/budgets/monthly")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/analytics/monthly-summary")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/analytics/category-spending")).andExpect(status().isUnauthorized());
    }

    @Test
    void rejectsInvalidMonthlyBudgetPayload() throws Exception {
        String token = mintJwt(UUID.randomUUID());
        mockMvc.perform(put("/api/v1/budgets/monthly")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"yearMonth":"2026-13","budgetAmount":-10}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.error.details.yearMonth").exists())
                .andExpect(jsonPath("$.error.details.budgetAmount").exists());
    }

    @Test
    void monthlySummarySerializesDecimalStrings() throws Exception {
        UUID userId = UUID.randomUUID();
        String token = mintJwt(userId);
        when(analyticsService.getMonthlySummary(userId, "2026-12"))
                .thenReturn(new MonthlyAnalyticsSummaryResponse(
                        "2026-12", "INR",
                        new BigDecimal("40000.00"),
                        new BigDecimal("14500.00"),
                        new BigDecimal("25500.00"),
                        4L,
                        new MonthlyBudgetProgressResponse(
                                UUID.randomUUID(), "2026-12", true, true,
                                new BigDecimal("25000.00"), new BigDecimal("14500.00"),
                                new BigDecimal("10500.00"), new BigDecimal("0.00"),
                                new BigDecimal("58.00"), "NORMAL", "INR")
                ));

        mockMvc.perform(get("/api/v1/analytics/monthly-summary?yearMonth=2026-12")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalIncome").value("40000.00"))
                .andExpect(jsonPath("$.data.netSavings").value("25500.00"))
                .andExpect(jsonPath("$.data.budget.utilizationPercent").value("58.00"));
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
