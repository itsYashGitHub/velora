package com.velora.user.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateUserProfileRequest(
        @Size(min = 2, max = 120, message = "Full name must be between 2 and 120 characters.")
        String fullName,

        @Pattern(regexp = "^[A-Z]{3}$", message = "Preferred currency must be a 3-letter uppercase ISO code.")
        String preferredCurrency,

        @Size(min = 1, max = 64, message = "Timezone must be between 1 and 64 characters.")
        String timezone
) {
}
