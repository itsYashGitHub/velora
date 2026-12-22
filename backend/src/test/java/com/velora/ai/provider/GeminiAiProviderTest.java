package com.velora.ai.provider;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.velora.ai.config.AiProperties;
import com.velora.ai.provider.AiProvider.AiGenerationRequest;
import com.velora.ai.provider.AiProvider.AiGenerationResult;
import com.velora.ai.provider.AiProvider.AiTurn;
import com.velora.common.exception.ApiException;
import java.io.IOException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class GeminiAiProviderTest {

    private final ObjectMapper objectMapper = new ObjectMapper();

    private AiProperties configuredProps() {
        AiProperties props = new AiProperties();
        props.setEnabled(true);
        props.setProvider("gemini");
        props.setApiKey("test-key-never-logged");
        props.setModel("gemini-2.5-flash");
        return props;
    }

    private AiGenerationRequest sampleRequest() {
        return new AiGenerationRequest("System prompt", List.of(new AiTurn("USER", "Hi")), 256);
    }

    @Test
    @SuppressWarnings("unchecked")
    void parsesSuccessfulGeminiResponse() throws Exception {
        HttpClient client = mock(HttpClient.class);
        HttpResponse<String> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn("""
                {"candidates":[{"content":{"parts":[{"text":"You spent ₹5,000 so far."}]}}]}
                """);
        when(client.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(response);

        GeminiAiProvider provider = new GeminiAiProvider(configuredProps(), objectMapper, client);
        AiGenerationResult result = provider.generate(sampleRequest());

        assertThat(result.text()).isEqualTo("You spent ₹5,000 so far.");
        assertThat(result.provider()).isEqualTo("gemini");
        assertThat(result.model()).isEqualTo("gemini-2.5-flash");
    }

    @Test
    void throwsServiceUnavailableWhenDisabledOrMissingApiKey() {
        AiProperties disabled = configuredProps();
        disabled.setEnabled(false);
        assertThatThrownBy(() -> new GeminiAiProvider(disabled, objectMapper, mock(HttpClient.class)).generate(sampleRequest()))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("AI_DISABLED"));

        AiProperties unconfigured = configuredProps();
        unconfigured.setApiKey("");
        assertThatThrownBy(() -> new GeminiAiProvider(unconfigured, objectMapper, mock(HttpClient.class)).generate(sampleRequest()))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("AI_NOT_CONFIGURED"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void mapsTimeoutAuthFailureRateLimitAndMalformedJson() throws Exception {
        HttpClient timeoutClient = mock(HttpClient.class);
        when(timeoutClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
                .thenThrow(new HttpTimeoutException("timeout"));
        assertThatThrownBy(() -> new GeminiAiProvider(configuredProps(), objectMapper, timeoutClient).generate(sampleRequest()))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.GATEWAY_TIMEOUT));

        HttpClient ioClient = mock(HttpClient.class);
        when(ioClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
                .thenThrow(new IOException("network down"));
        assertThatThrownBy(() -> new GeminiAiProvider(configuredProps(), objectMapper, ioClient).generate(sampleRequest()))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("AI_PROVIDER_UNAVAILABLE"));

        HttpClient authClient = mock(HttpClient.class);
        HttpResponse<String> authResp = mock(HttpResponse.class);
        when(authResp.statusCode()).thenReturn(403);
        when(authClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(authResp);
        assertThatThrownBy(() -> new GeminiAiProvider(configuredProps(), objectMapper, authClient).generate(sampleRequest()))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("AI_CREDENTIALS_INVALID"));

        HttpClient rateClient = mock(HttpClient.class);
        HttpResponse<String> rateResp = mock(HttpResponse.class);
        when(rateResp.statusCode()).thenReturn(429);
        when(rateClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(rateResp);
        assertThatThrownBy(() -> new GeminiAiProvider(configuredProps(), objectMapper, rateClient).generate(sampleRequest()))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS));

        HttpResponse<String> notFoundResp = mock(HttpResponse.class);
        when(notFoundResp.statusCode()).thenReturn(404);
        HttpClient notFoundClient = mock(HttpClient.class);
        when(notFoundClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(notFoundResp);
        assertThatThrownBy(() -> new GeminiAiProvider(configuredProps(), objectMapper, notFoundClient).generate(sampleRequest()))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("AI_MODEL_NOT_FOUND"));

        HttpClient badJsonClient = mock(HttpClient.class);
        HttpResponse<String> badJsonResp = mock(HttpResponse.class);
        when(badJsonResp.statusCode()).thenReturn(200);
        when(badJsonResp.body()).thenReturn("{not-json");
        when(badJsonClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(badJsonResp);
        assertThatThrownBy(() -> new GeminiAiProvider(configuredProps(), objectMapper, badJsonClient).generate(sampleRequest()))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getCode()).isEqualTo("AI_MALFORMED_RESPONSE"));
    }
}
