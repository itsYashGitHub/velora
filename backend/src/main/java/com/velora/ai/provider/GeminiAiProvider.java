package com.velora.ai.provider;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.velora.ai.config.AiProperties;
import com.velora.common.exception.ApiException;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Google Gemini REST provider using JDK 21 HttpClient (no external SDK dependency).
 * Credentials are passed exclusively via the server-side x-goog-api-key header and never logged.
 */
@Component
public class GeminiAiProvider implements AiProvider {

    private static final Logger log = LoggerFactory.getLogger(GeminiAiProvider.class);

    private final AiProperties properties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    @Autowired
    public GeminiAiProvider(AiProperties properties, ObjectMapper objectMapper) {
        this(
                properties,
                objectMapper,
                HttpClient.newBuilder()
                        .connectTimeout(Duration.ofMillis(Math.max(1000, properties.getConnectTimeoutMs())))
                        .build()
        );
    }

    public GeminiAiProvider(AiProperties properties, ObjectMapper objectMapper, HttpClient httpClient) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.httpClient = httpClient;
    }

    @Override
    public String providerName() {
        return "gemini";
    }

    @Override
    public boolean isAvailable() {
        return properties.isConfigured() && providerName().equalsIgnoreCase(properties.getProvider());
    }

    @Override
    public AiGenerationResult generate(AiGenerationRequest request) {
        if (!properties.isEnabled()) {
            throw new ApiException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "AI_DISABLED",
                    "Velora AI is currently disabled on this server."
            );
        }
        if (!isAvailable()) {
            throw new ApiException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "AI_NOT_CONFIGURED",
                    "Velora AI is not configured yet. Set VELORA_AI_API_KEY on the server to enable AI responses."
            );
        }

        String baseUrl = properties.getBaseUrl().trim().replaceAll("/+$", "");
        String model = properties.getModel().trim();
        URI uri = URI.create(baseUrl + "/v1beta/models/" + model + ":generateContent");

        String bodyJson;
        try {
            bodyJson = buildRequestBody(request);
        } catch (IOException ex) {
            throw new ApiException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "AI_REQUEST_BUILD_FAILED",
                    "Could not prepare the AI request."
            );
        }

        HttpRequest httpRequest = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofMillis(Math.max(1000, properties.getReadTimeoutMs())))
                .header("Content-Type", "application/json")
                .header("x-goog-api-key", properties.getApiKey().trim())
                .POST(HttpRequest.BodyPublishers.ofString(bodyJson))
                .build();

        HttpResponse<String> response;
        try {
            response = httpClient.send(httpRequest, HttpResponse.BodyHandlers.ofString());
        } catch (HttpTimeoutException ex) {
            log.warn("Gemini request timed out (model={})", model);
            throw new ApiException(
                    HttpStatus.GATEWAY_TIMEOUT,
                    "AI_TIMEOUT",
                    "Velora AI took too long to respond. Please try again."
            );
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new ApiException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "AI_INTERRUPTED",
                    "The AI request was interrupted. Please try again."
            );
        } catch (IOException ex) {
            log.warn("Gemini connection failure (model={}): {}", model, ex.getClass().getSimpleName());
            throw new ApiException(
                    HttpStatus.BAD_GATEWAY,
                    "AI_PROVIDER_UNAVAILABLE",
                    "Unable to reach the configured AI provider right now."
            );
        }

        int status = response.statusCode();
        if (status == 401 || status == 403) {
            log.warn("Gemini rejected credentials with HTTP {}", status);
            throw new ApiException(
                    HttpStatus.BAD_GATEWAY,
                    "AI_CREDENTIALS_INVALID",
                    "The server's AI provider credentials were rejected."
            );
        }
        if (status == 429) {
            log.warn("Gemini rate limit reached (HTTP 429)");
            throw new ApiException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "AI_PROVIDER_RATE_LIMITED",
                    "The AI provider is temporarily rate-limited. Please try again shortly."
            );
        }
        if (status == 404) {
            log.warn("Gemini model not found or unavailable (HTTP 404, model={})", model);
            throw new ApiException(
                    HttpStatus.BAD_GATEWAY,
                    "AI_MODEL_NOT_FOUND",
                    "The configured AI model is unavailable for this API key. Check VELORA_AI_MODEL on the server."
            );
        }
        if (status < 200 || status >= 300) {
            log.warn("Gemini returned HTTP {} (model={})", status, model);
            throw new ApiException(
                    HttpStatus.BAD_GATEWAY,
                    "AI_PROVIDER_ERROR",
                    "The AI provider could not complete this request right now."
            );
        }

        String text = parseResponseText(response.body());
        return new AiGenerationResult(text, providerName(), model);
    }

    private String buildRequestBody(AiGenerationRequest request) throws IOException {
        ObjectNode root = objectMapper.createObjectNode();

        ObjectNode systemInstruction = root.putObject("systemInstruction");
        ArrayNode sysParts = systemInstruction.putArray("parts");
        sysParts.addObject().put("text", request.systemInstruction());

        ArrayNode contents = root.putArray("contents");
        for (AiTurn turn : request.turns()) {
            ObjectNode contentNode = contents.addObject();
            String geminiRole = "ASSISTANT".equalsIgnoreCase(turn.role()) ? "model" : "user";
            contentNode.put("role", geminiRole);
            contentNode.putArray("parts").addObject().put("text", turn.text());
        }

        ObjectNode generationConfig = root.putObject("generationConfig");
        int maxTokens = request.maxOutputTokens() > 0
                ? request.maxOutputTokens()
                : properties.getMaxOutputTokens();
        generationConfig.put("maxOutputTokens", maxTokens);
        generationConfig.put("temperature", 0.2);

        return objectMapper.writeValueAsString(root);
    }

    private String parseResponseText(String responseBody) {
        if (responseBody == null || responseBody.isBlank()) {
            throw new ApiException(
                    HttpStatus.BAD_GATEWAY,
                    "AI_MALFORMED_RESPONSE",
                    "The AI provider returned an empty response."
            );
        }
        try {
            JsonNode root = objectMapper.readTree(responseBody);
            JsonNode candidates = root.path("candidates");
            if (!candidates.isArray() || candidates.isEmpty()) {
                throw new ApiException(
                        HttpStatus.BAD_GATEWAY,
                        "AI_MALFORMED_RESPONSE",
                        "The AI provider did not return an answer."
                );
            }
            JsonNode parts = candidates.get(0).path("content").path("parts");
            if (!parts.isArray() || parts.isEmpty()) {
                throw new ApiException(
                        HttpStatus.BAD_GATEWAY,
                        "AI_MALFORMED_RESPONSE",
                        "The AI provider returned an incomplete response."
                );
            }
            StringBuilder sb = new StringBuilder();
            for (JsonNode part : parts) {
                if (part.hasNonNull("text")) {
                    if (!sb.isEmpty()) {
                        sb.append('\n');
                    }
                    sb.append(part.get("text").asText());
                }
            }
            String result = sb.toString().trim();
            if (result.isEmpty()) {
                throw new ApiException(
                        HttpStatus.BAD_GATEWAY,
                        "AI_MALFORMED_RESPONSE",
                        "The AI provider returned blank text."
                );
            }
            return result;
        } catch (ApiException ex) {
            throw ex;
        } catch (IOException ex) {
            throw new ApiException(
                    HttpStatus.BAD_GATEWAY,
                    "AI_MALFORMED_RESPONSE",
                    "Could not parse the AI provider response."
            );
        }
    }
}
