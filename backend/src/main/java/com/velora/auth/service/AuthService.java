package com.velora.auth.service;

import com.velora.auth.config.JwtProperties;
import com.velora.auth.dto.AuthResponse;
import com.velora.auth.dto.DemoStatusResponse;
import com.velora.auth.dto.LoginRequest;
import com.velora.auth.dto.RegisterRequest;
import com.velora.auth.entity.RefreshToken;
import com.velora.auth.repository.RefreshTokenRepository;
import com.velora.common.config.DemoProperties;
import com.velora.common.exception.ApiException;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.entity.User;
import com.velora.user.service.UserService;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    private final UserService userService;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final TokenHashService tokenHashService;
    private final JwtProperties jwtProperties;
    private final String timingGuardHash;
    private DemoProperties demoProperties;

    public AuthService(
            UserService userService,
            RefreshTokenRepository refreshTokenRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            TokenHashService tokenHashService,
            JwtProperties jwtProperties
    ) {
        this.userService = userService;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.tokenHashService = tokenHashService;
        this.jwtProperties = jwtProperties;
        this.timingGuardHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    @Autowired(required = false)
    public void setDemoProperties(DemoProperties demoProperties) {
        this.demoProperties = demoProperties;
    }

    public DemoStatusResponse getDemoStatus() {
        if (demoProperties == null || !demoProperties.isEnabled() || demoProperties.getNormalizedEmail().isEmpty()) {
            return new DemoStatusResponse(false, null, null, false);
        }
        return new DemoStatusResponse(
                true,
                demoProperties.getNormalizedEmail(),
                demoProperties.getFullName(),
                demoProperties.isPasswordLoginEnabled()
        );
    }

    @Transactional
    public AuthSessionResult loginDemo() {
        if (demoProperties == null || !demoProperties.isEnabled() || demoProperties.getNormalizedEmail().isEmpty()) {
            throw new ApiException(
                    HttpStatus.NOT_FOUND,
                    "DEMO_DISABLED",
                    "The demo account is not enabled on this server."
            );
        }
        User demoUser = userService.findByNormalizedEmail(demoProperties.getNormalizedEmail())
                .orElseThrow(() -> new ApiException(
                        HttpStatus.SERVICE_UNAVAILABLE,
                        "DEMO_UNAVAILABLE",
                        "The demo account is not ready yet. Please try again in a moment."
                ));
        userService.ensureActive(demoUser);
        return issueSession(demoUser);
    }

    public record AuthSessionResult(
            String accessToken,
            long accessExpiresInSeconds,
            String rawRefreshToken,
            long refreshExpiresInSeconds,
            UserProfileResponse user
    ) {
        public AuthResponse toResponse(boolean includeRefreshTokenInBody) {
            if (includeRefreshTokenInBody) {
                return AuthResponse.forMobile(
                        accessToken,
                        accessExpiresInSeconds,
                        rawRefreshToken,
                        refreshExpiresInSeconds,
                        user
                );
            }
            return AuthResponse.forWeb(accessToken, accessExpiresInSeconds, user);
        }
    }

    @Transactional
    public AuthSessionResult register(RegisterRequest request) {
        String passwordHash = passwordEncoder.encode(request.password());
        User user = userService.createUserWithDefaultPreferences(
                request.fullName(),
                request.email(),
                passwordHash
        );
        log.info("Registered new user account id={}", user.getId());
        return issueSession(user);
    }

    @Transactional
    public AuthSessionResult login(LoginRequest request) {
        Optional<User> userOpt = userService.findByNormalizedEmail(request.email());
        if (userOpt.isEmpty()) {
            passwordEncoder.matches(request.password(), timingGuardHash);
            throw new ApiException(
                    HttpStatus.UNAUTHORIZED,
                    "INVALID_CREDENTIALS",
                    "Invalid email or password."
            );
        }

        User user = userOpt.get();
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new ApiException(
                    HttpStatus.UNAUTHORIZED,
                    "INVALID_CREDENTIALS",
                    "Invalid email or password."
            );
        }

        userService.ensureActive(user);
        log.debug("Authenticated user session id={}", user.getId());
        return issueSession(user);
    }

    @Transactional(noRollbackFor = ApiException.class)
    public AuthSessionResult refresh(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw invalidRefreshToken();
        }

        Instant now = Instant.now();
        String tokenHash = tokenHashService.hashToken(rawRefreshToken.trim());
        RefreshToken existing = refreshTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(this::invalidRefreshToken);

        if (existing.isRevoked()) {
            int revokedCount = refreshTokenRepository.revokeAllActiveByUserId(existing.getUserId(), now);
            log.warn(
                    "Refresh token reuse detected for userId={}; revoked {} active token(s).",
                    existing.getUserId(),
                    revokedCount
            );
            throw invalidRefreshToken();
        }

        if (existing.isExpired(now)) {
            refreshTokenRepository.revokeIfActive(existing.getId(), now);
            throw invalidRefreshToken();
        }

        int updatedRows = refreshTokenRepository.revokeIfActive(existing.getId(), now);
        if (updatedRows != 1) {
            throw invalidRefreshToken();
        }

        User user = userService.findActiveUserById(existing.getUserId());
        return issueSession(user);
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }
        String tokenHash = tokenHashService.hashToken(rawRefreshToken.trim());
        refreshTokenRepository.findByTokenHash(tokenHash)
                .ifPresent(token -> refreshTokenRepository.revokeIfActive(token.getId(), Instant.now()));
    }

    private AuthSessionResult issueSession(User user) {
        Instant now = Instant.now();
        String accessToken = jwtService.issueAccessToken(user);
        String rawRefreshToken = tokenHashService.generateRawToken();
        String refreshTokenHash = tokenHashService.hashToken(rawRefreshToken);
        Instant refreshExpiresAt = now.plus(jwtProperties.getRefreshTokenExpiration());

        refreshTokenRepository.save(new RefreshToken(user.getId(), refreshTokenHash, refreshExpiresAt));

        return new AuthSessionResult(
                accessToken,
                jwtService.getAccessTokenExpiresInSeconds(),
                rawRefreshToken,
                jwtService.getRefreshTokenExpiresInSeconds(),
                userService.toProfileResponse(user)
        );
    }

    private ApiException invalidRefreshToken() {
        return new ApiException(
                HttpStatus.UNAUTHORIZED,
                "INVALID_REFRESH_TOKEN",
                "Refresh token is invalid, expired, or has been revoked."
        );
    }
}
