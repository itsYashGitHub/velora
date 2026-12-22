package com.velora.ai.dto;

import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import com.fasterxml.jackson.databind.ser.std.ToStringSerializer;
import com.velora.ai.entity.AiConversation;
import com.velora.ai.entity.AiMessage;
import com.velora.ai.entity.AiMessageRole;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class AiDtos {

    private AiDtos() {
    }

    public record CreateConversationRequest(
            @Size(max = 120, message = "Title must be 120 characters or fewer.")
            String title
    ) {
    }

    public record SendMessageRequest(
            @NotBlank(message = "Message content is required.")
            @Size(max = 2000, message = "Messages must be 2,000 characters or fewer.")
            String content
    ) {
    }

    public record ConversationSummaryResponse(
            UUID id,
            String title,
            Instant createdAt,
            Instant updatedAt
    ) {
        public static ConversationSummaryResponse from(AiConversation c) {
            return new ConversationSummaryResponse(c.getId(), c.getTitle(), c.getCreatedAt(), c.getUpdatedAt());
        }
    }

    public record MessageResponse(
            UUID id,
            AiMessageRole role,
            String content,
            String metadataJson,
            Instant createdAt
    ) {
        public static MessageResponse from(AiMessage m) {
            return new MessageResponse(m.getId(), m.getRole(), m.getContent(), m.getMetadataJson(), m.getCreatedAt());
        }
    }

    public record ConversationDetailResponse(
            UUID id,
            String title,
            Instant createdAt,
            Instant updatedAt,
            List<MessageResponse> messages
    ) {
        public static ConversationDetailResponse from(AiConversation c, List<AiMessage> messages) {
            return new ConversationDetailResponse(
                    c.getId(),
                    c.getTitle(),
                    c.getCreatedAt(),
                    c.getUpdatedAt(),
                    messages.stream().map(MessageResponse::from).toList()
            );
        }
    }

    public record SendMessageResponse(
            UUID conversationId,
            String conversationTitle,
            MessageResponse userMessage,
            MessageResponse assistantMessage,
            AffordabilityResponse affordability
    ) {
    }

    public record AffordabilityCheckRequest(
            @NotNull(message = "Purchase amount is required.")
            @DecimalMin(value = "0.01", message = "Purchase amount must be greater than zero.")
            @Digits(integer = 17, fraction = 2, message = "Amount can have up to 17 integer digits and 2 decimal places.")
            BigDecimal amount,

            @Size(max = 120, message = "Description must be 120 characters or fewer.")
            String description
    ) {
    }

    public record AffordabilityResponse(
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal purchaseAmount,
            String description,
            String preferredCurrency,
            String status,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal currentTrackedBalance,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal balanceAfterPurchase,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal remainingMonthlyBudget,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal expectedRemainingIncome,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal upcomingRecurringExpenses,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal estimatedRemainingVariableExpenses,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal projectedMonthEndBalanceBefore,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal projectedMonthEndBalanceAfter,
            List<String> reasons,
            String disclaimer,
            String aiExplanation,
            boolean aiExplanationAvailable
    ) {
        public static final String DEFAULT_DISCLAIMER =
                "Affordability status is computed deterministically from your estimated tracked balance "
                        + "(not a verified live bank balance), active recurring commitments (expected salary is "
                        + "not guaranteed), and historical spending estimates.";
    }

    public record GenerateMonthlyReviewRequest(
            @NotBlank(message = "Month is required.")
            @Pattern(regexp = "^[0-9]{4}-(0[1-9]|1[0-2])$", message = "Month must use YYYY-MM format.")
            String yearMonth,

            Boolean forceRefresh
    ) {
    }

    public record MonthlyReviewCategoryItem(
            String categoryName,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal amount,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal sharePercent
    ) {
    }

    public record MonthlyReviewSummary(
            String yearMonth,
            String preferredCurrency,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal totalIncome,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal totalExpenses,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal netSavings,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal savingsRatePercent,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal budgetAmount,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal budgetUtilizationPercent,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal recurringEmiTotal,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal recurringSubscriptionTotal,
            @JsonSerialize(using = ToStringSerializer.class) BigDecimal totalRecurringCommitments,
            List<MonthlyReviewCategoryItem> topCategories,
            List<String> highlights,
            List<String> attentionAreas,
            boolean hasSufficientData
    ) {
    }

    public record MonthlyReviewResponse(
            String yearMonth,
            String preferredCurrency,
            boolean cached,
            String providerUsed,
            Instant generatedAt,
            MonthlyReviewSummary summary,
            String narrative,
            boolean aiNarrativeAvailable,
            String disclaimer
    ) {
    }
}
