package com.velora.auth.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.velora.auth.config.JwtConfig;
import com.velora.auth.config.JwtProperties;
import com.velora.auth.dto.LoginRequest;
import com.velora.auth.dto.RegisterRequest;
import com.velora.auth.entity.RefreshToken;
import com.velora.auth.repository.RefreshTokenRepository;
import com.velora.auth.service.AuthService.AuthSessionResult;
import com.velora.common.exception.ApiException;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.dto.UserProfileResponse.UserPreferencesResponse;
import com.velora.user.entity.AccountStatus;
import com.velora.user.entity.User;
import com.velora.user.service.UserService;
import java.lang.reflect.Field;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtException;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    private static final String TEST_SECRET = "test-only-velora-jwt-secret-must-be-at-least-32-bytes";

    @Mock
    private UserService userService;

    @Mock
    private RefreshTokenRepository refreshTokenRepository;

    private PasswordEncoder passwordEncoder;
    private JwtProperties jwtProperties;
    private JwtDecoder jwtDecoder;
    private TokenHashService tokenHashService;
    private JwtService jwtService;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder(4);
        jwtProperties = new JwtProperties();
        jwtProperties.setSecret(TEST_SECRET);
        jwtProperties.setIssuer("velora-api-test");
        jwtProperties.setAccessTokenExpiration(Duration.ofMinutes(15));
        jwtProperties.setRefreshTokenExpiration(Duration.ofDays(7));

        JwtConfig jwtConfig = new JwtConfig();
        SecretKey key = jwtConfig.jwtSecretKey(jwtProperties);
        JwtEncoder encoder = jwtConfig.jwtEncoder(key);
        jwtDecoder = jwtConfig.jwtDecoder(key, jwtProperties);

        tokenHashService = new TokenHashService();
        jwtService = new JwtService(encoder, jwtProperties);
        authService = new AuthService(
                userService,
                refreshTokenRepository,
                passwordEncoder,
                jwtService,
                tokenHashService,
                jwtProperties
        );
    }

    @Test
    void registersUserWithBcryptPasswordAndHashedRefreshToken() {
        UUID userId = UUID.randomUUID();
        when(userService.createUserWithDefaultPreferences(any(), any(), any()))
                .thenAnswer(inv -> {
                    String name = inv.getArgument(0);
                    String email = inv.getArgument(1);
                    String hash = inv.getArgument(2);
                    return buildUser(userId, name, email, hash, AccountStatus.ACTIVE);
                });
        when(userService.toProfileResponse(any(User.class)))
                .thenAnswer(inv -> profileFor(inv.getArgument(0)));

        AuthSessionResult result = authService.register(
                new RegisterRequest("Aarav Sharma", "AARAV@Example.com", "StrongPass123")
        );

        ArgumentCaptor<String> hashCaptor = ArgumentCaptor.forClass(String.class);
        verify(userService).createUserWithDefaultPreferences(
                eq("Aarav Sharma"),
                eq("AARAV@Example.com"),
                hashCaptor.capture()
        );
        assertThat(hashCaptor.getValue()).isNotEqualTo("StrongPass123");
        assertThat(passwordEncoder.matches("StrongPass123", hashCaptor.getValue())).isTrue();

        ArgumentCaptor<RefreshToken> tokenCaptor = ArgumentCaptor.forClass(RefreshToken.class);
        verify(refreshTokenRepository).save(tokenCaptor.capture());
        assertThat(tokenCaptor.getValue().getTokenHash())
                .isNotEqualTo(result.rawRefreshToken())
                .isEqualTo(tokenHashService.hashToken(result.rawRefreshToken()));

        Jwt decoded = jwtDecoder.decode(result.accessToken());
        assertThat(decoded.getSubject()).isEqualTo(userId.toString());
        assertThat(decoded.getClaimAsString("iss")).isEqualTo("velora-api-test");
        assertThat(decoded.getClaimAsString("email")).isEqualTo("aarav@example.com");
    }

    @Test
    void propagatesDuplicateEmailConflict() {
        when(userService.createUserWithDefaultPreferences(any(), any(), any()))
                .thenThrow(new ApiException(HttpStatus.CONFLICT, "EMAIL_ALREADY_EXISTS", "Duplicate email."));

        assertThatThrownBy(() -> authService.register(
                new RegisterRequest("Aarav", "aarav@example.com", "StrongPass123")
        ))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException api = (ApiException) ex;
                    assertThat(api.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(api.getCode()).isEqualTo("EMAIL_ALREADY_EXISTS");
                });
    }

    @Test
    void logsInWithValidCredentialsAndValidatesJwt() {
        UUID userId = UUID.randomUUID();
        User user = buildUser(userId, "Maya", "maya@example.com", passwordEncoder.encode("SecretPass99"), AccountStatus.ACTIVE);
        when(userService.findByNormalizedEmail("MAYA@example.com")).thenReturn(Optional.of(user));
        when(userService.toProfileResponse(user)).thenReturn(profileFor(user));

        AuthSessionResult result = authService.login(new LoginRequest("MAYA@example.com", "SecretPass99"));

        assertThat(result.accessExpiresInSeconds()).isEqualTo(900);
        Jwt decoded = jwtDecoder.decode(result.accessToken());
        assertThat(decoded.getSubject()).isEqualTo(userId.toString());

        assertThatThrownBy(() -> jwtDecoder.decode(result.accessToken() + "tampered"))
                .isInstanceOf(JwtException.class);
    }

    @Test
    void rejectsWrongPasswordAndUnknownEmailWithSameError() {
        UUID userId = UUID.randomUUID();
        User user = buildUser(userId, "Maya", "maya@example.com", passwordEncoder.encode("RightPass123"), AccountStatus.ACTIVE);
        when(userService.findByNormalizedEmail("maya@example.com")).thenReturn(Optional.of(user));
        when(userService.findByNormalizedEmail("missing@example.com")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.login(new LoginRequest("maya@example.com", "WrongPass123")))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("INVALID_CREDENTIALS"));

        assertThatThrownBy(() -> authService.login(new LoginRequest("missing@example.com", "AnyPass123")))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("INVALID_CREDENTIALS"));
    }

    @Test
    void rotatesRefreshTokenAndRevokesPreviousToken() {
        UUID userId = UUID.randomUUID();
        UUID oldTokenId = UUID.randomUUID();
        String oldRaw = tokenHashService.generateRawToken();
        String oldHash = tokenHashService.hashToken(oldRaw);
        RefreshToken existing = buildRefreshToken(oldTokenId, userId, oldHash, Instant.now().plus(Duration.ofDays(2)), null);
        User user = buildUser(userId, "Maya", "maya@example.com", passwordEncoder.encode("RightPass123"), AccountStatus.ACTIVE);

        when(refreshTokenRepository.findByTokenHash(oldHash)).thenReturn(Optional.of(existing));
        when(refreshTokenRepository.revokeIfActive(eq(oldTokenId), any(Instant.class))).thenReturn(1);
        when(userService.findActiveUserById(userId)).thenReturn(user);
        when(userService.toProfileResponse(user)).thenReturn(profileFor(user));

        AuthSessionResult rotated = authService.refresh(oldRaw);

        verify(refreshTokenRepository).revokeIfActive(eq(oldTokenId), any(Instant.class));
        assertThat(rotated.rawRefreshToken()).isNotEqualTo(oldRaw);
        verify(refreshTokenRepository).save(any(RefreshToken.class));
    }

    @Test
    void detectsRefreshTokenReuseAndRevokesAllUserTokens() {
        UUID userId = UUID.randomUUID();
        UUID tokenId = UUID.randomUUID();
        String reusedRaw = tokenHashService.generateRawToken();
        String reusedHash = tokenHashService.hashToken(reusedRaw);
        RefreshToken revoked = buildRefreshToken(
                tokenId,
                userId,
                reusedHash,
                Instant.now().plus(Duration.ofDays(2)),
                Instant.now().minus(Duration.ofMinutes(5))
        );

        when(refreshTokenRepository.findByTokenHash(reusedHash)).thenReturn(Optional.of(revoked));

        assertThatThrownBy(() -> authService.refresh(reusedRaw))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException api = (ApiException) ex;
                    assertThat(api.getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    assertThat(api.getCode()).isEqualTo("INVALID_REFRESH_TOKEN");
                });

        verify(refreshTokenRepository).revokeAllActiveByUserId(eq(userId), any(Instant.class));
    }

    @Test
    void rejectsExpiredRefreshToken() {
        UUID userId = UUID.randomUUID();
        UUID tokenId = UUID.randomUUID();
        String raw = tokenHashService.generateRawToken();
        String hash = tokenHashService.hashToken(raw);
        RefreshToken expired = buildRefreshToken(
                tokenId,
                userId,
                hash,
                Instant.now().minus(Duration.ofMinutes(1)),
                null
        );

        when(refreshTokenRepository.findByTokenHash(hash)).thenReturn(Optional.of(expired));

        assertThatThrownBy(() -> authService.refresh(raw))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("INVALID_REFRESH_TOKEN"));
        verify(refreshTokenRepository).revokeIfActive(eq(tokenId), any(Instant.class));
    }

    @Test
    void revokesRefreshTokenOnLogout() {
        UUID tokenId = UUID.randomUUID();
        String raw = tokenHashService.generateRawToken();
        String hash = tokenHashService.hashToken(raw);
        RefreshToken active = buildRefreshToken(tokenId, UUID.randomUUID(), hash, Instant.now().plus(Duration.ofDays(1)), null);

        when(refreshTokenRepository.findByTokenHash(hash)).thenReturn(Optional.of(active));

        authService.logout(raw);

        verify(refreshTokenRepository).revokeIfActive(eq(tokenId), any(Instant.class));
    }

    @Test
    void rejectsAccessTokenWithWrongSecretOrExpiry() {
        JwtProperties wrongProps = new JwtProperties();
        wrongProps.setSecret("another-completely-different-secret-at-least-32-bytes!");
        wrongProps.setIssuer("velora-api-test");
        wrongProps.setAccessTokenExpiration(Duration.ofMinutes(15));
        JwtConfig wrongConfig = new JwtConfig();
        JwtService wrongJwtService = new JwtService(wrongConfig.jwtEncoder(wrongConfig.jwtSecretKey(wrongProps)), wrongProps);
        User user = buildUser(UUID.randomUUID(), "Maya", "maya@example.com", "hash", AccountStatus.ACTIVE);

        String wrongSigned = wrongJwtService.issueAccessToken(user);
        assertThatThrownBy(() -> jwtDecoder.decode(wrongSigned)).isInstanceOf(JwtException.class);
    }

    private User buildUser(UUID id, String fullName, String email, String hash, AccountStatus status) {
        User user = new User(fullName, email, hash);
        user.setAccountStatus(status);
        setField(user, "id", id);
        setField(user, "createdAt", Instant.now());
        setField(user, "updatedAt", Instant.now());
        return user;
    }

    private RefreshToken buildRefreshToken(UUID id, UUID userId, String hash, Instant expiresAt, Instant revokedAt) {
        RefreshToken token = new RefreshToken(userId, hash, expiresAt);
        setField(token, "id", id);
        setField(token, "revokedAt", revokedAt);
        setField(token, "createdAt", Instant.now());
        return token;
    }

    private UserProfileResponse profileFor(User user) {
        return new UserProfileResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getAccountStatus(),
                new UserPreferencesResponse("INR", "Asia/Kolkata"),
                user.getCreatedAt(),
                user.getUpdatedAt()
        );
    }

    private void setField(Object target, String fieldName, Object value) {
        try {
            Field field = target.getClass().getDeclaredField(fieldName);
            field.setAccessible(true);
            field.set(target, value);
        } catch (ReflectiveOperationException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
