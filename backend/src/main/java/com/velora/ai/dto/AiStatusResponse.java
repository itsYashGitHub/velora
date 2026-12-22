package com.velora.ai.dto;

import java.util.List;

public record AiStatusResponse(
        boolean enabled,
        boolean configured,
        boolean available,
        String provider,
        String model,
        String privacyDisclosure,
        String adviceDisclaimer,
        List<String> suggestedQuestions,
        String unavailableReason
) {
    public static final String PRIVACY_DISCLOSURE =
            "To answer your questions, Velora sends minimized, aggregated summaries of your relevant "
                    + "financial data (never passwords, tokens, or full transaction histories) to the "
                    + "configured server-side AI provider.";

    public static final String ADVICE_DISCLAIMER =
            "Velora AI is an informational budgeting assistant, not a licensed financial advisor. "
                    + "All financial figures come from Velora's backend calculations; verify important "
                    + "decisions with a qualified professional.";

    public static final List<String> DEFAULT_SUGGESTIONS = List.of(
            "Analyze my spending this month",
            "Where can I save more money?",
            "Am I on track with my monthly budget?",
            "Compare this month with last month",
            "Review my recurring commitments",
            "Predict my month-end balance"
    );
}
