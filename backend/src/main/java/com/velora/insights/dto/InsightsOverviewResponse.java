package com.velora.insights.dto;

public record InsightsOverviewResponse(
        String yearMonth,
        String preferredCurrency,
        SpendingInsightsResponse spending,
        BalanceProjectionResponse projection,
        FinancialHealthResponse financialHealth,
        long unreadNotifications
) {
}
