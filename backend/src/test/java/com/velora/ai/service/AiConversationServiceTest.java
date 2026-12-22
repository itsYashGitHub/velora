package com.velora.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.velora.ai.config.AiProperties;
import com.velora.ai.dto.AiDtos.AffordabilityResponse;
import com.velora.ai.dto.AiDtos.SendMessageResponse;
import com.velora.ai.entity.AiConversation;
import com.velora.ai.entity.AiMessage;
import com.velora.ai.provider.AiProvider;
import com.velora.ai.provider.AiProvider.AiGenerationResult;
import com.velora.ai.repository.AiConversationRepository;
import com.velora.ai.repository.AiMessageRepository;
import com.velora.common.exception.ApiException;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

@ExtendWith(MockitoExtension.class)
class AiConversationServiceTest {

    @Mock
    private AiConversationRepository conversationRepository;
    @Mock
    private AiMessageRepository messageRepository;
    @Mock
    private FinancialContextService contextService;
    @Mock
    private AffordabilityService affordabilityService;
    @Mock
    private AiProvider aiProvider;
    @Mock
    private UserService userService;

    private AiProperties properties;
    private AiConversationService service;

    @BeforeEach
    void setUp() {
        properties = new AiProperties();
        properties.setEnabled(true);
        properties.setApiKey("test-key");
        properties.setRateLimitPerMinute(1);
        properties.setRateLimitPerDay(5);
        service = new AiConversationService(
                conversationRepository,
                messageRepository,
                contextService,
                affordabilityService,
                aiProvider,
                new AiRateLimiter(properties),
                properties,
                userService,
                new ObjectMapper()
        );
    }

    @Test
    void detectsInlineAffordabilityQuestionPersistsMessagesAndEnforcesRateLimit() {
        UUID userId = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        AiConversation conversation = new AiConversation(userId, "New conversation");

        when(conversationRepository.findByIdAndUserId(convId, userId)).thenReturn(Optional.of(conversation));
        when(aiProvider.isAvailable()).thenReturn(true);
        when(messageRepository.findByConversationIdOrderByCreatedAtDesc(eq(convId), any())).thenReturn(List.of());

        AffordabilityResponse aff = new AffordabilityResponse(
                new BigDecimal("60000.00"), null, "INR", "CAUTION",
                new BigDecimal("70000.00"), new BigDecimal("10000.00"),
                null, BigDecimal.ZERO, new BigDecimal("8000.00"), new BigDecimal("5000.00"),
                new BigDecimal("57000.00"), new BigDecimal("-3000.00"),
                List.of("Narrow buffer"), AffordabilityResponse.DEFAULT_DISCLAIMER, null, false
        );
        when(affordabilityService.analyze(eq(userId), eq(new BigDecimal("60000")), eq(null))).thenReturn(aff);
        when(contextService.buildContextForQuestion(eq(userId), any(), eq(aff))).thenReturn("ctx");
        when(aiProvider.generate(any())).thenReturn(new AiGenerationResult("Caution advised.", "gemini", "gemini-2.5-flash"));
        when(messageRepository.saveAndFlush(any(AiMessage.class))).thenAnswer(inv -> inv.getArgument(0));

        SendMessageResponse res = service.sendMessage(userId, convId, "Can I afford a laptop worth ₹60,000?");

        assertThat(res.affordability()).isNotNull();
        assertThat(res.affordability().status()).isEqualTo("CAUTION");
        assertThat(res.assistantMessage().content()).isEqualTo("Caution advised.");
        assertThat(res.conversationTitle()).contains("laptop");

        // Second immediate message hits rate limit (1/minute in test)
        assertThatThrownBy(() -> service.sendMessage(userId, convId, "Follow up?"))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS));
    }

    @Test
    void enforcesConversationOwnershipAndIsolation() {
        UUID otherUser = UUID.randomUUID();
        UUID convId = UUID.randomUUID();
        when(conversationRepository.findByIdAndUserId(convId, otherUser)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getConversation(otherUser, convId))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
        assertThatThrownBy(() -> service.deleteConversation(otherUser, convId))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
    }
}
