package com.velora.auth.controller;

import com.velora.auth.config.RefreshCookieProperties;
import com.velora.auth.dto.AuthResponse;
import com.velora.auth.dto.DemoStatusResponse;
import com.velora.auth.dto.LoginRequest;
import com.velora.auth.dto.RefreshTokenRequest;
import com.velora.auth.dto.RegisterRequest;
import com.velora.auth.service.AuthService;
import com.velora.auth.service.AuthService.AuthSessionResult;
import com.velora.common.api.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Authentication", description = "User registration, login, token refresh, and logout")
public class AuthController {

    private static final String CLIENT_PLATFORM_HEADER = "X-Client-Platform";
    private static final String PLATFORM_MOBILE = "mobile";

    private final AuthService authService;
    private final RefreshCookieProperties cookieProperties;

    public AuthController(AuthService authService, RefreshCookieProperties cookieProperties) {
        this.authService = authService;
        this.cookieProperties = cookieProperties;
    }

    @PostMapping("/register")
    @Operation(summary = "Register a new user account")
    public ResponseEntity<ApiResponse<AuthResponse>> register(
            @Valid @RequestBody RegisterRequest body,
            @RequestHeader(value = CLIENT_PLATFORM_HEADER, required = false) String clientPlatform,
            HttpServletRequest request
    ) {
        AuthSessionResult result = authService.register(body);
        boolean isMobile = isMobileClient(clientPlatform);
        ResponseEntity.BodyBuilder builder = ResponseEntity.status(HttpStatus.CREATED);
        if (!isMobile) {
            builder.header(
                    HttpHeaders.SET_COOKIE,
                    buildRefreshCookie(result.rawRefreshToken(), result.refreshExpiresInSeconds()).toString()
            );
        }
        return builder.body(ApiResponse.ok(result.toResponse(isMobile), request.getRequestURI()));
    }

    @PostMapping("/login")
    @Operation(summary = "Authenticate with email and password")
    public ResponseEntity<ApiResponse<AuthResponse>> login(
            @Valid @RequestBody LoginRequest body,
            @RequestHeader(value = CLIENT_PLATFORM_HEADER, required = false) String clientPlatform,
            HttpServletRequest request
    ) {
        AuthSessionResult result = authService.login(body);
        boolean isMobile = isMobileClient(clientPlatform);
        ResponseEntity.BodyBuilder builder = ResponseEntity.ok();
        if (!isMobile) {
            builder.header(
                    HttpHeaders.SET_COOKIE,
                    buildRefreshCookie(result.rawRefreshToken(), result.refreshExpiresInSeconds()).toString()
            );
        }
        return builder.body(ApiResponse.ok(result.toResponse(isMobile), request.getRequestURI()));
    }

    @GetMapping("/demo")
    @Operation(summary = "Check whether the read-only demo account is enabled")
    public ResponseEntity<ApiResponse<DemoStatusResponse>> demoStatus(HttpServletRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(authService.getDemoStatus(), request.getRequestURI()));
    }

    @PostMapping("/demo")
    @Operation(summary = "Sign in to the read-only demo showcase account")
    public ResponseEntity<ApiResponse<AuthResponse>> loginDemo(
            @RequestHeader(value = CLIENT_PLATFORM_HEADER, required = false) String clientPlatform,
            HttpServletRequest request
    ) {
        AuthSessionResult result = authService.loginDemo();
        boolean isMobile = isMobileClient(clientPlatform);
        ResponseEntity.BodyBuilder builder = ResponseEntity.ok();
        if (!isMobile) {
            builder.header(
                    HttpHeaders.SET_COOKIE,
                    buildRefreshCookie(result.rawRefreshToken(), result.refreshExpiresInSeconds()).toString()
            );
        }
        return builder.body(ApiResponse.ok(result.toResponse(isMobile), request.getRequestURI()));
    }

    @PostMapping("/refresh")
    @Operation(summary = "Rotate refresh token and issue a new access token")
    public ResponseEntity<ApiResponse<AuthResponse>> refresh(
            @RequestBody(required = false) RefreshTokenRequest body,
            @RequestHeader(value = CLIENT_PLATFORM_HEADER, required = false) String clientPlatform,
            HttpServletRequest request
    ) {
        String cookieToken = extractRefreshTokenCookie(request);
        boolean hasCookie = cookieToken != null && !cookieToken.isBlank();
        String tokenToUse = hasCookie ? cookieToken : (body != null ? body.refreshToken() : null);

        AuthSessionResult result = authService.refresh(tokenToUse);
        boolean returnInBody = isMobileClient(clientPlatform) || (!hasCookie && clientPlatform == null);

        ResponseEntity.BodyBuilder builder = ResponseEntity.ok();
        if (!returnInBody) {
            builder.header(
                    HttpHeaders.SET_COOKIE,
                    buildRefreshCookie(result.rawRefreshToken(), result.refreshExpiresInSeconds()).toString()
            );
        }
        return builder.body(ApiResponse.ok(result.toResponse(returnInBody), request.getRequestURI()));
    }

    @PostMapping("/logout")
    @Operation(summary = "Revoke refresh token and clear session cookie")
    public ResponseEntity<ApiResponse<Map<String, Boolean>>> logout(
            @RequestBody(required = false) RefreshTokenRequest body,
            HttpServletRequest request
    ) {
        String cookieToken = extractRefreshTokenCookie(request);
        String bodyToken = body != null ? body.refreshToken() : null;
        String tokenToRevoke = (cookieToken != null && !cookieToken.isBlank()) ? cookieToken : bodyToken;

        authService.logout(tokenToRevoke);

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, buildClearedRefreshCookie().toString())
                .body(ApiResponse.ok(Map.of("loggedOut", true), request.getRequestURI()));
    }

    private boolean isMobileClient(String clientPlatform) {
        return clientPlatform != null && PLATFORM_MOBILE.equalsIgnoreCase(clientPlatform.trim());
    }

    private String extractRefreshTokenCookie(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        for (Cookie cookie : cookies) {
            if (cookieProperties.getName().equals(cookie.getName())) {
                return cookie.getValue();
            }
        }
        return null;
    }

    private ResponseCookie buildRefreshCookie(String value, long maxAgeSeconds) {
        return ResponseCookie.from(cookieProperties.getName(), value)
                .httpOnly(true)
                .secure(cookieProperties.isSecure())
                .sameSite(cookieProperties.getSameSite())
                .path(cookieProperties.getPath())
                .maxAge(Duration.ofSeconds(maxAgeSeconds))
                .build();
    }

    private ResponseCookie buildClearedRefreshCookie() {
        return ResponseCookie.from(cookieProperties.getName(), "")
                .httpOnly(true)
                .secure(cookieProperties.isSecure())
                .sameSite(cookieProperties.getSameSite())
                .path(cookieProperties.getPath())
                .maxAge(Duration.ZERO)
                .build();
    }
}
