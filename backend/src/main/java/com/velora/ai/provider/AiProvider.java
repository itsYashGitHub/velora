package com.velora.ai.provider;

import java.util.List;

public interface AiProvider {

    String providerName();

    boolean isAvailable();

    AiGenerationResult generate(AiGenerationRequest request);

    record AiGenerationRequest(
            String systemInstruction,
            List<AiTurn> turns,
            int maxOutputTokens
    ) {
    }

    record AiTurn(String role, String text) {
    }

    record AiGenerationResult(
            String text,
            String provider,
            String model
    ) {
    }
}
