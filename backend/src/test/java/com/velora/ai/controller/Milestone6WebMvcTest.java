package com.velora.ai.controller;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.velora.ai.dto.AiDtos.AffordabilityResponse;
import com.velora.ai.dto.AiStatusResponse;
import com.velora.ai.service.AiConversationService;
import com.velora.ai.service.AiMonthlyReviewService;
import com.velora.auth.config.JwtConfig;
import com.velora.common.config.SecurityConfig;
import com.velora.common.exception.GlobalExceptionHandler;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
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
        controllers = {AiController.class},
        excludeAutoConfiguration = UserDetailsServiceAutoConfiguration.class
)
@Import({SecurityConfig.class, JwtConfig.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = {
        "velora.security.jwt.secret=test-only-jwt-signing-secret-minimum-32-bytes-long",
        "velora.security.jwt.issuer=velora-api-test",
        "velora.security.refresh-cookie.secure=true",
        "velora.security.refresh-cookie.same-site=Lax"
})
class Milestone6WebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtEncoder jwtEncoder;

    @MockBean
    private AiConversationService conversationService;

    @MockBean
    private AiMonthlyReviewService monthlyReviewService;

    @Test
    void aiEndpointsRequireAuthentication() throws Exception {
        mockMvc.perform(get("/api/v1/ai/status")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/ai/conversations")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/ai/affordability-check")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/ai/monthly-review")).andExpect(status().isUnauthorized());
    }

    @Test
    void rejectsInvalidAffordabilityAmountAndReturnsExactDecimalStrings() throws Exception {
        UUID userId = UUID.randomUUID();
        String token = mintJwt(userId);

        mockMvc.perform(post("/api/v1/ai/affordability-check")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"amount":-50}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));

        when(conversationService.checkAffordabilityWithExplanation(userId, new BigDecimal("60000.00"), "Laptop"))
                .thenReturn(new AffordabilityResponse(
                        new BigDecimal("60000.00"), "Laptop", "INR", "CAUTION",
                        new BigDecimal("70000.00"), new BigDecimal("10000.00"),
                        null, BigDecimal.ZERO, new BigDecimal("8000.00"), new BigDecimal("5000.00"),
                        new BigDecimal("57000.00"), new BigDecimal("-3000.00"),
                        List.of("Narrow buffer"), AffordabilityResponse.DEFAULT_DISCLAIMER, null, false
                ));

        mockMvc.perform(post("/api/v1/ai/affordability-check")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"amount":"60000.00","description":"Laptop"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CAUTION"))
                .andExpect(jsonPath("$.data.purchaseAmount").value("60000.00"))
                .andExpect(jsonPath("$.data.projectedMonthEndBalanceAfter").value("-3000.00"));
    }

    @Test
    void statusDoesNotLeakApiKey() throws Exception {
        String token = mintJwt(UUID.randomUUID());
        when(conversationService.getStatus()).thenReturn(new AiStatusResponse(
                true, false, false, "gemini", "gemini-2.5-flash",
                AiStatusResponse.PRIVACY_DISCLOSURE, AiStatusResponse.ADVICE_DISCLAIMER,
                AiStatusResponse.DEFAULT_SUGGESTIONS, "Not configured"
        ));

        mockMvc.perform(get("/api/v1/ai/status")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.apiKey").doesNotExist())
                .andExpect(jsonPath("$.data.configured").value(false));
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
