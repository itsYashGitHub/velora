package com.velora.user.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.velora.common.exception.ApiException;
import com.velora.user.dto.UpdateUserProfileRequest;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.entity.AccountStatus;
import com.velora.user.entity.User;
import com.velora.user.entity.UserPreference;
import com.velora.user.repository.UserPreferenceRepository;
import com.velora.user.repository.UserRepository;
import java.lang.reflect.Field;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private UserPreferenceRepository userPreferenceRepository;

    @InjectMocks
    private UserService userService;

    @Test
    void isolatesUserProfileLookupByAuthenticatedUserId() {
        UUID userAId = UUID.randomUUID();
        UUID userBId = UUID.randomUUID();
        User userA = buildUser(userAId, "Alice", "alice@example.com", AccountStatus.ACTIVE);
        UserPreference prefsA = UserPreference.defaultsFor(userA);

        when(userRepository.findById(userAId)).thenReturn(Optional.of(userA));
        when(userPreferenceRepository.findByUserId(userAId)).thenReturn(Optional.of(prefsA));
        when(userRepository.findById(userBId)).thenReturn(Optional.empty());

        UserProfileResponse profileA = userService.getCurrentUserProfile(userAId);
        assertThat(profileA.email()).isEqualTo("alice@example.com");
        assertThat(profileA.preferences().preferredCurrency()).isEqualTo("INR");
        assertThat(profileA.preferences().timezone()).isEqualTo("Asia/Kolkata");

        assertThatThrownBy(() -> userService.getCurrentUserProfile(userBId))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("USER_NOT_FOUND"));
    }

    @Test
    void updatesOnlyAuthenticatedUserProfileAndPreferences() {
        UUID userId = UUID.randomUUID();
        User user = buildUser(userId, "Alice", "alice@example.com", AccountStatus.ACTIVE);
        UserPreference prefs = UserPreference.defaultsFor(user);

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(userPreferenceRepository.findByUserId(userId)).thenReturn(Optional.of(prefs));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userPreferenceRepository.save(any(UserPreference.class))).thenAnswer(inv -> inv.getArgument(0));

        UserProfileResponse updated = userService.updateCurrentUserProfile(
                userId,
                new UpdateUserProfileRequest("Alice Verma", "USD", "America/New_York")
        );

        assertThat(updated.fullName()).isEqualTo("Alice Verma");
        assertThat(updated.preferences().preferredCurrency()).isEqualTo("USD");
        assertThat(updated.preferences().timezone()).isEqualTo("America/New_York");
    }

    @Test
    void rejectsInvalidTimezoneAndCurrency() {
        UUID userId = UUID.randomUUID();
        User user = buildUser(userId, "Alice", "alice@example.com", AccountStatus.ACTIVE);
        UserPreference prefs = UserPreference.defaultsFor(user);

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(userPreferenceRepository.findByUserId(userId)).thenReturn(Optional.of(prefs));

        assertThatThrownBy(() -> userService.updateCurrentUserProfile(
                userId,
                new UpdateUserProfileRequest(null, "ZZZ", null)
        ))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("INVALID_CURRENCY"));

        assertThatThrownBy(() -> userService.updateCurrentUserProfile(
                userId,
                new UpdateUserProfileRequest(null, null, "Mars/Olympus")
        ))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("INVALID_TIMEZONE"));
    }

    @Test
    void rejectsSuspendedAccountAccess() {
        UUID userId = UUID.randomUUID();
        User suspended = buildUser(userId, "Bob", "bob@example.com", AccountStatus.SUSPENDED);
        when(userRepository.findById(userId)).thenReturn(Optional.of(suspended));

        assertThatThrownBy(() -> userService.getCurrentUserProfile(userId))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("ACCOUNT_INACTIVE"));
    }

    private User buildUser(UUID id, String fullName, String email, AccountStatus status) {
        User user = new User(fullName, email, "bcrypt-hash");
        user.setAccountStatus(status);
        try {
            Field idField = User.class.getDeclaredField("id");
            idField.setAccessible(true);
            idField.set(user, id);
            Field createdField = User.class.getDeclaredField("createdAt");
            createdField.setAccessible(true);
            createdField.set(user, Instant.now());
            Field updatedField = User.class.getDeclaredField("updatedAt");
            updatedField.setAccessible(true);
            updatedField.set(user, Instant.now());
        } catch (ReflectiveOperationException ex) {
            throw new IllegalStateException(ex);
        }
        return user;
    }
}
