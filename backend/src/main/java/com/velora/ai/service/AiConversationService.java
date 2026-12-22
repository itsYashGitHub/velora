package com.velora.ai.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.velora.ai.config.AiProperties;
import com.velora.ai.dto.AiDtos.AffordabilityResponse;
import com.velora.ai.dto.AiDtos.ConversationDetailResponse;
import com.velora.ai.dto.AiDtos.ConversationSummaryResponse;
import com.velora.ai.dto.AiDtos.MessageResponse;
import com.velora.ai.dto.AiDtos.SendMessageResponse;
import com.velora.ai.dto.AiStatusResponse;
import com.velora.ai.entity.AiConversation;
import com.velora.ai.entity.AiMessage;
import com.velora.ai.entity.AiMessageRole;
import com.velora.ai.provider.AiProvider;
import com.velora.ai.provider.AiProvider.AiGenerationRequest;
import com.velora.ai.provider.AiProvider.AiGenerationResult;
import com.velora.ai.provider.AiProvider.AiTurn;
import com.velora.ai.repository.AiConversationRepository;
import com.velora.ai.repository.AiMessageRepository;
import com.velora.common.api.PagedResponse;
import com.velora.common.exception.ApiException;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AiConversationService {

    private static final Logger log = LoggerFactory.getLogger(AiConversationService.class);
    private static final Pattern AFFORDABILITY_AMOUNT_PATTERN = Pattern.compile(
            "(?i)(?:afford|buy|purchase|spend).*?(?:₹|rs\\.?|inr|\\$|€|£)?\\s*([0-9][0-9,]*(?:\\.[0-9]{1,2})?)"
    );

    private final AiConversationRepository conversationRepository;
    private final AiMessageRepository messageRepository;
    private final FinancialContextService contextService;
    private final AffordabilityService affordabilityService;
    private final AiProvider aiProvider;
    private final AiRateLimiter rateLimiter;
    private final AiProperties properties;
    private final UserService userService;
    private final ObjectMapper objectMapper;

    public AiConversationService(
            AiConversationRepository conversationRepository,
            AiMessageRepository messageRepository,
            FinancialContextService contextService,
            AffordabilityService affordabilityService,
            AiProvider aiProvider,
            AiRateLimiter rateLimiter,
            AiProperties properties,
            UserService userService,
            ObjectMapper objectMapper
    ) {
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
        this.contextService = contextService;
        this.affordabilityService = affordabilityService;
        this.aiProvider = aiProvider;
        this.rateLimiter = rateLimiter;
        this.properties = properties;
        this.userService = userService;
        this.objectMapper = objectMapper;
    }

    public AiStatusResponse getStatus() {
        boolean enabled = properties.isEnabled();
        boolean configured = properties.isConfigured();
        boolean available = aiProvider.isAvailable();
        String unavailableReason = null;
        if (!enabled) {
            unavailableReason = "Velora AI is disabled on this server (VELORA_AI_ENABLED=false).";
        } else if (!configured) {
            unavailableReason = "Velora AI API key is not configured. Set VELORA_AI_API_KEY on the server to enable AI chat.";
        } else if (!available) {
            unavailableReason = "Configured AI provider '" + properties.getProvider() + "' is unavailable.";
        }
        return new AiStatusResponse(
                enabled,
                configured,
                available,
                properties.getProvider(),
                properties.getModel(),
                AiStatusResponse.PRIVACY_DISCLOSURE,
                AiStatusResponse.ADVICE_DISCLAIMER,
                AiStatusResponse.DEFAULT_SUGGESTIONS,
                unavailableReason
        );
    }

    @Transactional
    public ConversationSummaryResponse createConversation(UUID userId, String rawTitle) {
        userService.findActiveUserById(userId);
        AiConversation saved = conversationRepository.saveAndFlush(new AiConversation(userId, rawTitle));
        return ConversationSummaryResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public PagedResponse<ConversationSummaryResponse> listConversations(UUID userId, int page, int size) {
        userService.findActiveUserById(userId);
        int safePage = Math.max(0, page);
        int safeSize = size <= 0 ? 20 : Math.min(size, 50);
        Page<AiConversation> result = conversationRepository.findByUserIdOrderByUpdatedAtDesc(
                userId, PageRequest.of(safePage, safeSize));
        List<ConversationSummaryResponse> items = result.getContent().stream()
                .map(ConversationSummaryResponse::from)
                .toList();
        return PagedResponse.from(result, items);
    }

    @Transactional(readOnly = true)
    public ConversationDetailResponse getConversation(UUID userId, UUID conversationId) {
        userService.findActiveUserById(userId);
        AiConversation conversation = requireOwnedConversation(userId, conversationId);
        List<AiMessage> messages = messageRepository.findByConversationIdOrderByCreatedAtAsc(conversationId);
        return ConversationDetailResponse.from(conversation, messages);
    }

    @Transactional
    public void deleteConversation(UUID userId, UUID conversationId) {
        userService.findActiveUserById(userId);
        AiConversation conversation = requireOwnedConversation(userId, conversationId);
        conversationRepository.delete(conversation);
        conversationRepository.flush();
    }

    public SendMessageResponse sendMessage(UUID userId, UUID conversationId, String rawContent) {
        userService.findActiveUserById(userId);
        AiConversation conversation = requireOwnedConversation(userId, conversationId);
        String content = rawContent == null ? "" : rawContent.trim();
        if (content.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "Message content cannot be blank.");
        }

        if (!properties.isEnabled()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AI_DISABLED", "Velora AI is currently disabled.");
        }
        if (!aiProvider.isAvailable()) {
            throw new ApiException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "AI_NOT_CONFIGURED",
                    "Velora AI is not configured on this server. Set VELORA_AI_API_KEY to enable chat responses."
            );
        }

        rateLimiter.checkAndConsume(userId);

        // Detect inline purchase affordability question and calculate deterministically
        AffordabilityResponse affordability = detectAndAnalyzeAffordability(userId, content);
        String financialContext = contextService.buildContextForQuestion(userId, content, affordability);

        // Bounded recent conversation history for follow-ups (oldest -> newest)
        int maxHistory = Math.max(2, properties.getMaxHistoryMessages());
        List<AiMessage> recentDesc = messageRepository.findByConversationIdOrderByCreatedAtDesc(
                conversationId, PageRequest.of(0, maxHistory));
        List<AiMessage> recentHistory = new ArrayList<>(recentDesc);
        Collections.reverse(recentHistory);

        List<AiTurn> turns = new ArrayList<>();
        for (AiMessage m : recentHistory) {
            turns.add(new AiTurn(m.getRole().name(), m.getContent()));
        }

        // Current turn attaches fresh server-side financial context (never stale old numbers)
        String contextualUserPrompt = "<financial_context>\n" + financialContext + "\n</financial_context>\n\n"
                + "<user_message>\n" + content + "\n</user_message>";
        turns.add(new AiTurn("USER", contextualUserPrompt));

        AiGenerationResult result = aiProvider.generate(new AiGenerationRequest(
                VeloraAiPrompts.CHAT_SYSTEM_INSTRUCTION,
                turns,
                properties.getMaxOutputTokens()
        ));

        // Update auto-title from first message if still default
        if (recentHistory.isEmpty() && "New conversation".equals(conversation.getTitle())) {
            conversation.setTitle(content.length() <= 60 ? content : content.substring(0, 57) + "...");
        }
        conversation.touch();
        conversationRepository.save(conversation);

        String metadataJson = serializeAffordabilityMetadata(affordability);
        AiMessage userMessage = messageRepository.saveAndFlush(
                new AiMessage(conversationId, AiMessageRole.USER, content, null));
        AiMessage assistantMessage = messageRepository.saveAndFlush(
                new AiMessage(conversationId, AiMessageRole.ASSISTANT, result.text(), metadataJson));

        return new SendMessageResponse(
                conversationId,
                conversation.getTitle(),
                MessageResponse.from(userMessage),
                MessageResponse.from(assistantMessage),
                affordability
        );
    }

    public AffordabilityResponse checkAffordabilityWithExplanation(
            UUID userId,
            BigDecimal amount,
            String description
    ) {
        AffordabilityResponse base = affordabilityService.analyze(userId, amount, description);
        var profile = userService.getCurrentUserProfile(userId);
        if ((profile != null && profile.isDemo()) || !aiProvider.isAvailable() || !rateLimiter.tryConsume(userId)) {
            return base;
        }

        try {
            String context = contextService.buildContextForQuestion(userId, "afford " + amount, base);
            String prompt = "<financial_context>\n" + context + "\n</financial_context>\n"
                    + "Explain the affordability status " + base.status() + " for this purchase.";
            AiGenerationResult result = aiProvider.generate(new AiGenerationRequest(
                    VeloraAiPrompts.AFFORDABILITY_SYSTEM_INSTRUCTION,
                    List.of(new AiTurn("USER", prompt)),
                    Math.min(400, properties.getMaxOutputTokens())
            ));
            return new AffordabilityResponse(
                    base.purchaseAmount(),
                    base.description(),
                    base.preferredCurrency(),
                    base.status(),
                    base.currentTrackedBalance(),
                    base.balanceAfterPurchase(),
                    base.remainingMonthlyBudget(),
                    base.expectedRemainingIncome(),
                    base.upcomingRecurringExpenses(),
                    base.estimatedRemainingVariableExpenses(),
                    base.projectedMonthEndBalanceBefore(),
                    base.projectedMonthEndBalanceAfter(),
                    base.reasons(),
                    base.disclaimer(),
                    result.text(),
                    true
            );
        } catch (ApiException ex) {
            log.warn("Affordability AI explanation skipped (code={})", ex.getCode());
            return base;
        }
    }

    private AffordabilityResponse detectAndAnalyzeAffordability(UUID userId, String message) {
        Matcher matcher = AFFORDABILITY_AMOUNT_PATTERN.matcher(message);
        if (!matcher.find()) {
            return null;
        }
        String rawNum = matcher.group(1).replace(",", "");
        try {
            BigDecimal amount = new BigDecimal(rawNum);
            if (amount.compareTo(BigDecimal.ZERO) <= 0) {
                return null;
            }
            return affordabilityService.analyze(userId, amount, null);
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private AiConversation requireOwnedConversation(UUID userId, UUID conversationId) {
        return conversationRepository.findByIdAndUserId(conversationId, userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "CONVERSATION_NOT_FOUND",
                        "Conversation was not found."
                ));
    }

    private String serializeAffordabilityMetadata(AffordabilityResponse affordability) {
        if (affordability == null) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(java.util.Map.of("affordability", affordability));
        } catch (Exception ex) {
            return null;
        }
    }
}
