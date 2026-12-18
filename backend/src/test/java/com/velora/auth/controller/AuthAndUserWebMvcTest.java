package com.velora.auth.controller;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.velora.auth.config.JwtConfig;
import com.velora.auth.service.AuthService;
import com.velora.auth.service.AuthService.AuthSessionResult;
import com.velora.common.config.SecurityConfig;
import com.velora.common.exception.GlobalExceptionHandler;
import com.velora.user.controller.UserController;
import com.velora.user.dto.UpdateUserProfileRequest;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.dto.UserProfileResponse.UserPreferencesResponse;
import com.velora.user.entity.AccountStatus;
import com.velora.user.service.UserService;
import jakarta.servlet.http.Cookie;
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
        controllers = {AuthController.class, UserController.class},
        excludeAutoConfiguration = UserDetailsServiceAutoConfiguration.class
)
@Import({SecurityConfig.class, JwtConfig.class, GlobalExceptionHandler.class})
@TestPropertySource(properties = {
        "velora.security.jwt.secret=test-only-jwt-signing-secret-minimum-32-bytes-long",
        "velora.security.jwt.issuer=velora-api-test",
        "velora.security.refresh-cookie.secure=true",
        "velora.security.refresh-cookie.same-site=Lax"
})
class AuthAndUserWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JwtEncoder jwtEncoder;

    @MockBean
    private AuthService authService;

    @MockBean
    private UserService userService;

    @Test
    void registerOnWebSetsHttpOnlyCookieAndOmitsRefreshTokenFromBody() throws Exception {
        UUID userId = UUID.randomUUID();
        UserProfileResponse profile = sampleProfile(userId, "Aarav", "aarav@example.com");
        AuthSessionResult session = new AuthSessionResult("access-jwt", 900, "raw-refresh-token", 604800, profile);
        when(authService.register(any())).thenReturn(session);

        mockMvc.perform(post("/api/v1/auth/register")
                        .header("X-Client-Platform", "web")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fullName":"Aarav","email":"aarav@example.com","password":"StrongPassword123"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("HttpOnly")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Secure")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("SameSite=Lax")))
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.accessToken").value("access-jwt"))
                .andExpect(jsonPath("$.data.refreshToken").doesNotExist());
    }

    @Test
    void registerOnMobileReturnsRefreshTokenInBodyWithoutCookie() throws Exception {
        UUID userId = UUID.randomUUID();
        UserProfileResponse profile = sampleProfile(userId, "Aarav", "aarav@example.com");
        AuthSessionResult session = new AuthSessionResult("access-jwt", 900, "raw-refresh-token", 604800, profile);
        when(authService.register(any())).thenReturn(session);

        mockMvc.perform(post("/api/v1/auth/register")
                        .header("X-Client-Platform", "mobile")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fullName":"Aarav","email":"aarav@example.com","password":"StrongPassword123"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE))
                .andExpect(jsonPath("$.data.refreshToken").value("raw-refresh-token"));
    }

    @Test
    void registerRejectsInvalidPayloadWithValidationDetails() throws Exception {
        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fullName":"","email":"not-an-email","password":"short"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.error.details.email").exists())
                .andExpect(jsonPath("$.error.details.password").exists());
    }

    @Test
    void refreshAndLogoutUseCookieOnWeb() throws Exception {
        UUID userId = UUID.randomUUID();
        UserProfileResponse profile = sampleProfile(userId, "Aarav", "aarav@example.com");
        AuthSessionResult rotated = new AuthSessionResult("new-access-jwt", 900, "new-refresh", 604800, profile);
        when(authService.refresh("old-cookie-token")).thenReturn(rotated);

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .header("X-Client-Platform", "web")
                        .cookie(new Cookie("velora_refresh_token", "old-cookie-token")))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("new-refresh")))
                .andExpect(jsonPath("$.data.accessToken").value("new-access-jwt"))
                .andExpect(jsonPath("$.data.refreshToken").doesNotExist());

        mockMvc.perform(post("/api/v1/auth/logout")
                        .cookie(new Cookie("velora_refresh_token", "new-refresh")))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")))
                .andExpect(jsonPath("$.data.loggedOut").value(true));
        verify(authService).logout("new-refresh");
    }

    @Test
    void usersMeRequiresValidBearerJwtAndScopesToSubject() throws Exception {
        mockMvc.perform(get("/api/v1/users/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));

        UUID userId = UUID.randomUUID();
        String token = mintJwt(userId, "aarav@example.com");
        UserProfileResponse profile = sampleProfile(userId, "Aarav", "aarav@example.com");
        when(userService.getCurrentUserProfile(userId)).thenReturn(profile);

        mockMvc.perform(get("/api/v1/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(userId.toString()))
                .andExpect(jsonPath("$.data.email").value("aarav@example.com"));

        UpdateUserProfileRequest update = new UpdateUserProfileRequest("Aarav K", "USD", "UTC");
        UserProfileResponse updated = new UserProfileResponse(
                userId,
                "Aarav K",
                "aarav@example.com",
                AccountStatus.ACTIVE,
                new UserPreferencesResponse("USD", "UTC"),
                profile.createdAt(),
                Instant.now()
        );
        when(userService.updateCurrentUserProfile(eq(userId), eq(update))).thenReturn(updated);

        mockMvc.perform(patch("/api/v1/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(update)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.fullName").value("Aarav K"))
                .andExpect(jsonPath("$.data.preferences.preferredCurrency").value("USD"));
    }

    private String mintJwt(UUID userId, String email) {
        Instant now = Instant.now();
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("velora-api-test")
                .issuedAt(now)
                .expiresAt(now.plusSeconds(900))
                .subject(userId.toString())
                .claim("email", email)
                .build();
        return jwtEncoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }

    private UserProfileResponse sampleProfile(UUID userId, String name, String email) {
        Instant now = Instant.now();
        return new UserProfileResponse(
                userId,
                name,
                email,
                AccountStatus.ACTIVE,
                new UserPreferencesResponse("INR", "Asia/Kolkata"),
                now,
                now
        );
    }
}
