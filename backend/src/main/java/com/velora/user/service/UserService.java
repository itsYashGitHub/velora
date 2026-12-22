package com.velora.user.service;

import com.velora.common.config.DemoProperties;
import com.velora.common.exception.ApiException;
import com.velora.user.dto.UpdateUserProfileRequest;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.dto.UserProfileResponse.UserPreferencesResponse;
import com.velora.user.entity.AccountStatus;
import com.velora.user.entity.User;
import com.velora.user.entity.UserPreference;
import com.velora.user.repository.UserPreferenceRepository;
import com.velora.user.repository.UserRepository;
import java.time.ZoneId;
import java.util.Currency;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

    private static final Set<String> VALID_TIMEZONES = ZoneId.getAvailableZoneIds();

    private final UserRepository userRepository;
    private final UserPreferenceRepository userPreferenceRepository;
    private DemoProperties demoProperties;

    public UserService(
            UserRepository userRepository,
            UserPreferenceRepository userPreferenceRepository
    ) {
        this.userRepository = userRepository;
        this.userPreferenceRepository = userPreferenceRepository;
    }

    @Autowired(required = false)
    public void setDemoProperties(DemoProperties demoProperties) {
        this.demoProperties = demoProperties;
    }

    public boolean isDemoUser(User user) {
        return user != null && demoProperties != null && demoProperties.isDemoEmail(user.getEmail());
    }

    @Transactional(readOnly = true)
    public boolean isDemoUserId(UUID userId) {
        if (userId == null || demoProperties == null || !demoProperties.isEnabled()) {
            return false;
        }
        return userRepository.findById(userId)
                .map(this::isDemoUser)
                .orElse(false);
    }

    @Transactional
    public User createUserWithDefaultPreferences(String fullName, String email, String passwordHash) {
        String normalizedEmail = User.normalizeEmail(email);
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "EMAIL_ALREADY_EXISTS",
                    "An account with this email address already exists."
            );
        }

        try {
            User savedUser = userRepository.saveAndFlush(new User(fullName, normalizedEmail, passwordHash));
            userPreferenceRepository.saveAndFlush(UserPreference.defaultsFor(savedUser));
            return savedUser;
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "EMAIL_ALREADY_EXISTS",
                    "An account with this email address already exists."
            );
        }
    }

    @Transactional(readOnly = true)
    public Optional<User> findByNormalizedEmail(String email) {
        return userRepository.findByEmail(User.normalizeEmail(email));
    }

    @Transactional(readOnly = true)
    public User findActiveUserById(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "USER_NOT_FOUND",
                        "User account was not found."
                ));
        ensureActive(user);
        return user;
    }

    public void ensureActive(User user) {
        if (user.getAccountStatus() != AccountStatus.ACTIVE) {
            throw new ApiException(
                    HttpStatus.FORBIDDEN,
                    "ACCOUNT_INACTIVE",
                    "This account is not currently active."
            );
        }
    }

    @Transactional(readOnly = true)
    public UserProfileResponse getCurrentUserProfile(UUID userId) {
        User user = findActiveUserById(userId);
        return toProfileResponse(user);
    }

    @Transactional(readOnly = true)
    public java.util.List<UUID> findActiveUserIds() {
        return userRepository.findIdsByAccountStatus(AccountStatus.ACTIVE);
    }

    @Transactional(readOnly = true)
    public String getUserTimezone(UUID userId) {
        return userPreferenceRepository.findByUserId(userId)
                .map(UserPreference::getTimezone)
                .filter(VALID_TIMEZONES::contains)
                .orElse("Asia/Kolkata");
    }

    @Transactional
    public UserProfileResponse updateCurrentUserProfile(UUID userId, UpdateUserProfileRequest request) {
        User user = findActiveUserById(userId);
        UserPreference preferences = userPreferenceRepository.findByUserId(userId)
                .orElseGet(() -> userPreferenceRepository.save(UserPreference.defaultsFor(user)));

        if (request.fullName() != null) {
            String trimmed = request.fullName().trim();
            if (trimmed.length() < 2) {
                throw new ApiException(
                        HttpStatus.BAD_REQUEST,
                        "VALIDATION_ERROR",
                        "Full name must be at least 2 characters."
                );
            }
            user.setFullName(trimmed);
        }

        if (request.preferredCurrency() != null) {
            String currency = request.preferredCurrency().trim().toUpperCase(Locale.ROOT);
            validateCurrencyCode(currency);
            preferences.setPreferredCurrency(currency);
        }

        if (request.timezone() != null) {
            String tz = request.timezone().trim();
            if (!VALID_TIMEZONES.contains(tz)) {
                throw new ApiException(
                        HttpStatus.BAD_REQUEST,
                        "INVALID_TIMEZONE",
                        "Provided timezone is not a recognized IANA timezone."
                );
            }
            preferences.setTimezone(tz);
        }

        User savedUser = userRepository.save(user);
        UserPreference savedPrefs = userPreferenceRepository.save(preferences);
        return buildProfileResponse(savedUser, savedPrefs);
    }

    @Transactional(readOnly = true)
    public UserProfileResponse toProfileResponse(User user) {
        UserPreference preferences = userPreferenceRepository.findByUserId(user.getId())
                .orElseGet(() -> UserPreference.defaultsFor(user));
        return buildProfileResponse(user, preferences);
    }

    private UserProfileResponse buildProfileResponse(User user, UserPreference preferences) {
        return new UserProfileResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getAccountStatus(),
                new UserPreferencesResponse(
                        preferences.getPreferredCurrency(),
                        preferences.getTimezone()
                ),
                user.getCreatedAt(),
                user.getUpdatedAt(),
                isDemoUser(user)
        );
    }

    private void validateCurrencyCode(String currencyCode) {
        try {
            Currency.getInstance(currencyCode);
        } catch (IllegalArgumentException ex) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_CURRENCY",
                    "Provided currency code is not a recognized ISO 4217 code."
            );
        }
    }
}
