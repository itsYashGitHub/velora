package com.velora.common.security;

import static org.hamcrest.Matchers.is;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.velora.ai.controller.AiController;
import com.velora.ai.dto.AiDtos.AffordabilityResponse;
import com.velora.ai.service.AiConversationService;
import com.velora.ai.service.AiMonthlyReviewService;
import com.velora.auth.config.JwtConfig;
import com.velora.auth.controller.AuthController;
import com.velora.auth.dto.DemoStatusResponse;
import com.velora.auth.service.AuthService;
import com.velora.auth.service.AuthService.AuthSessionResult;
import com.velora.common.config.SecurityConfig;
import com.velora.common.exception.GlobalExceptionHandler;
import com.velora.user.controller.UserController;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.dto.UserProfileResponse.UserPreferencesResponse;
import com.velora.user.entity.AccountStatus;
import com.velora.user.service.UserService;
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
        controllers = {AuthController.class, UserController.class, AiController.class},
        excludeAutoConfiguration = UserDetailsServiceAutoConfiguration.class
)
@Import({SecurityConfig.class, JwtConfig.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = {
        "velora.security.jwt.secret=test-only-jwt-signing-secret-minimum-32-bytes-long",
        "velora.security.jwt.issuer=velora-api-test",
        "velora.security.refresh-cookie.secure=true",
        "velora.security.refresh-cookie.same-site=Lax",
        "velora.demo.enabled=true",
        "velora.demo.email=demo@velora.app",
        "velora.demo.full-name=Demo Explorer"
})
class DemoReadOnlyWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtEncoder jwtEncoder;

    @MockBean
    private AuthService authService;

    @MockBean
    private UserService userService;

    @MockBean
    private AiConversationService conversationService;

    @MockBean
    private AiMonthlyReviewService monthlyReviewService;

    private String mintToken(UUID userId, String email) {
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("velora-api-test")
                .issuedAt(now)
                .expiresAt(now.plusSeconds(900))
                .subject(userId.toString())
                .claim("email", email)
                .build();
        return jwtEncoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }

    @Test
    void returnsDemoStatusAndAllowsOneClickDemoLogin() throws Exception {
        UUID demoId = UUID.randomUUID();
        UserProfileResponse demoProfile = new UserProfileResponse(
                demoId,
                "Demo Explorer",
                "demo@velora.app",
                AccountStatus.ACTIVE,
                new UserPreferencesResponse("INR", "Asia/Kolkata"),
                Instant.now(),
                Instant.now(),
                true
        );

        when(authService.getDemoStatus())
                .thenReturn(new DemoStatusResponse(true, "demo@velora.app", "Demo Explorer", false));
        when(authService.loginDemo())
                .thenReturn(new AuthSessionResult("demo-jwt", 900L, "demo-refresh", 604800L, demoProfile));

        mockMvc.perform(get("/api/v1/auth/demo"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.enabled", is(true)))
                .andExpect(jsonPath("$.data.email", is("demo@velora.app")))
                .andExpect(jsonPath("$.data.passwordLoginEnabled", is(false)));

        mockMvc.perform(post("/api/v1/auth/demo"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.isDemo", is(true)))
                .andExpect(jsonPath("$.data.user.email", is("demo@velora.app")));
    }

    @Test
    void blocksMutatingRequestsForDemoUserWithDemoReadOnlyCode() throws Exception {
        UUID demoId = UUID.randomUUID();
        String demoToken = mintToken(demoId, "demo@velora.app");

        mockMvc.perform(patch("/api/v1/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + demoToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Changed Name\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("DEMO_READ_ONLY")));

        mockMvc.perform(delete("/api/v1/ai/conversations/" + UUID.randomUUID())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + demoToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code", is("DEMO_READ_ONLY")));

        mockMvc.perform(post("/api/v1/ai/conversations")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + demoToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Test\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code", is("DEMO_READ_ONLY")));
    }

    @Test
    void allowsReadAndAffordabilityCheckForDemoUser() throws Exception {
        UUID demoId = UUID.randomUUID();
        String demoToken = mintToken(demoId, "demo@velora.app");

        UserProfileResponse demoProfile = new UserProfileResponse(
                demoId, "Demo Explorer", "demo@velora.app", AccountStatus.ACTIVE,
                new UserPreferencesResponse("INR", "Asia/Kolkata"), Instant.now(), Instant.now(), true
        );
        when(userService.getCurrentUserProfile(demoId)).thenReturn(demoProfile);

        AffordabilityResponse result = new AffordabilityResponse(
                new BigDecimal("45000.00"), "Laptop", "INR", "COMFORTABLE",
                new BigDecimal("120000.00"), new BigDecimal("75000.00"),
                new BigDecimal("20000.00"), new BigDecimal("15000.00"),
                new BigDecimal("5000.00"), new BigDecimal("10000.00"),
                new BigDecimal("120000.00"), new BigDecimal("75000.00"),
                List.of("Fits comfortably."), "Disclaimer", null, false
        );
        when(conversationService.checkAffordabilityWithExplanation(
                demoId, new BigDecimal("45000.00"), "Laptop"
        )).thenReturn(result);

        mockMvc.perform(get("/api/v1/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + demoToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.isDemo", is(true)));

        mockMvc.perform(post("/api/v1/ai/affordability-check")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + demoToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":\"45000.00\",\"description\":\"Laptop\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status", is("COMFORTABLE")));
    }

    @Test
    void doesNotBlockRegularUsers() throws Exception {
        UUID userId = UUID.randomUUID();
        String regularToken = mintToken(userId, "aarav@example.com");
        UserProfileResponse updated = new UserProfileResponse(
                userId, "Aarav Updated", "aarav@example.com", AccountStatus.ACTIVE,
                new UserPreferencesResponse("INR", "Asia/Kolkata"), Instant.now(), Instant.now(), false
        );
        when(userService.updateCurrentUserProfile(org.mockito.ArgumentMatchers.eq(userId), org.mockito.ArgumentMatchers.any()))
                .thenReturn(updated);

        mockMvc.perform(patch("/api/v1/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + regularToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Aarav Updated\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.fullName", is("Aarav Updated")))
                .andExpect(jsonPath("$.data.isDemo", is(false)));
    }
}
