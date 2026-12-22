package com.velora.ai.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.velora.ai.config.AiProperties;
import com.velora.ai.dto.AiDtos.MonthlyReviewCategoryItem;
import com.velora.ai.dto.AiDtos.MonthlyReviewResponse;
import com.velora.ai.dto.AiDtos.MonthlyReviewSummary;
import com.velora.ai.entity.AiMonthlyReview;
import com.velora.ai.provider.AiProvider;
import com.velora.ai.provider.AiProvider.AiGenerationRequest;
import com.velora.ai.provider.AiProvider.AiGenerationResult;
import com.velora.ai.provider.AiProvider.AiTurn;
import com.velora.ai.repository.AiMonthlyReviewRepository;
import com.velora.budget.dto.MonthlyBudgetProgressResponse;
import com.velora.budget.service.BudgetService;
import com.velora.common.exception.ApiException;
import com.velora.insights.dto.SpendingInsightsResponse;
import com.velora.insights.dto.SpendingInsightsResponse.CategoryComparisonItem;
import com.velora.insights.service.MoneyFormatter;
import com.velora.insights.service.SpendingInsightService;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AiMonthlyReviewService {

    private static final Logger log = LoggerFactory.getLogger(AiMonthlyReviewService.class);
    private static final String DISCLAIMER =
            "Monthly review figures come deterministically from your recorded transactions and active "
                    + "schedules. Velora AI is an informational budgeting assistant, not a licensed financial advisor.";

    private final AiMonthlyReviewRepository reviewRepository;
    private final SpendingInsightService spendingInsightService;
    private final BudgetService budgetService;
    private final UserService userService;
    private final AiProvider aiProvider;
    private final AiRateLimiter rateLimiter;
    private final AiProperties properties;
    private final ObjectMapper objectMapper;

    public AiMonthlyReviewService(
            AiMonthlyReviewRepository reviewRepository,
            SpendingInsightService spendingInsightService,
            BudgetService budgetService,
            UserService userService,
            AiProvider aiProvider,
            AiRateLimiter rateLimiter,
            AiProperties properties,
            ObjectMapper objectMapper
    ) {
        this.reviewRepository = reviewRepository;
        this.spendingInsightService = spendingInsightService;
        this.budgetService = budgetService;
        this.userService = userService;
        this.aiProvider = aiProvider;
        this.rateLimiter = rateLimiter;
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public Optional<MonthlyReviewResponse> getCachedReview(UUID userId, String rawYearMonth) {
        UserProfileResponse profile = userService.getCurrentUserProfile(userId);
        YearMonth ym = budgetService.parseYearMonth(rawYearMonth);
        String timezone = profile.preferences().timezone();
        String currency = profile.preferences().preferredCurrency();
        LocalDate today = LocalDate.now(ZoneId.of(timezone));

        Optional<AiMonthlyReview> cachedOpt = reviewRepository.findByUserIdAndYearMonth(userId, ym.toString());
        if (cachedOpt.isEmpty()) {
            return Optional.empty();
        }
        AiMonthlyReview cached = cachedOpt.get();
        MonthlyReviewSummary currentSummary = buildSummary(userId, ym, today, currency);
        String currentFingerprint = fingerprint(serializeSummary(currentSummary));
        if (!currentFingerprint.equals(cached.getDataFingerprint())) {
            // Underlying financial data changed — stale cache should not be served as current
            return Optional.empty();
        }
        return Optional.of(new MonthlyReviewResponse(
                ym.toString(),
                currency,
                true,
                cached.getProviderUsed(),
                cached.getGeneratedAt(),
                currentSummary,
                cached.getNarrative(),
                !"deterministic".equals(cached.getProviderUsed()),
                DISCLAIMER
        ));
    }

    @Transactional
    public MonthlyReviewResponse generateReview(UUID userId, String rawYearMonth, boolean forceRefresh) {
        UserProfileResponse profile = userService.getCurrentUserProfile(userId);
        YearMonth ym = budgetService.parseYearMonth(rawYearMonth);
        String timezone = profile.preferences().timezone();
        String currency = profile.preferences().preferredCurrency();
        LocalDate today = LocalDate.now(ZoneId.of(timezone));

        MonthlyReviewSummary summary = buildSummary(userId, ym, today, currency);
        String summaryJson = serializeSummary(summary);
        String dataFingerprint = fingerprint(summaryJson);

        Optional<AiMonthlyReview> existingOpt = reviewRepository.findByUserIdAndYearMonth(userId, ym.toString());
        if (!forceRefresh && existingOpt.isPresent()) {
            AiMonthlyReview existing = existingOpt.get();
            if (dataFingerprint.equals(existing.getDataFingerprint())) {
                return new MonthlyReviewResponse(
                        ym.toString(),
                        currency,
                        true,
                        existing.getProviderUsed(),
                        existing.getGeneratedAt(),
                        summary,
                        existing.getNarrative(),
                        !"deterministic".equals(existing.getProviderUsed()),
                        DISCLAIMER
                );
            }
        }

        String narrative;
        String providerUsed;
        boolean aiUsed = false;

        if (!summary.hasSufficientData()) {
            narrative = "Not enough financial activity was recorded for " + ym
                    + " to generate a meaningful AI review yet. Record income or expense entries for this month and try again.";
            providerUsed = "deterministic";
        } else if (!aiProvider.isAvailable()) {
            narrative = buildDeterministicFallbackNarrative(summary);
            providerUsed = "deterministic";
        } else {
            rateLimiter.checkAndConsume(userId);
            String prompt = "<monthly_summary>\n" + summaryJson + "\n</monthly_summary>\n"
                    + "Write the monthly financial review for " + ym + ".";
            try {
                AiGenerationResult result = aiProvider.generate(new AiGenerationRequest(
                        VeloraAiPrompts.MONTHLY_REVIEW_SYSTEM_INSTRUCTION,
                        List.of(new AiTurn("USER", prompt)),
                        properties.getMaxOutputTokens()
                ));
                narrative = result.text();
                providerUsed = result.provider() + ":" + result.model();
                aiUsed = true;
            } catch (ApiException ex) {
                log.warn("Falling back to deterministic monthly review summary (code={})", ex.getCode());
                narrative = buildDeterministicFallbackNarrative(summary);
                providerUsed = "deterministic";
            }
        }

        final String finalNarrative = narrative;
        final String finalProviderUsed = providerUsed;
        AiMonthlyReview saved = existingOpt
                .map(existing -> {
                    existing.update(dataFingerprint, summaryJson, finalNarrative, finalProviderUsed);
                    return reviewRepository.saveAndFlush(existing);
                })
                .orElseGet(() -> reviewRepository.saveAndFlush(new AiMonthlyReview(
                        userId, ym.toString(), dataFingerprint, summaryJson, finalNarrative, finalProviderUsed
                )));

        return new MonthlyReviewResponse(
                ym.toString(),
                currency,
                false,
                saved.getProviderUsed(),
                saved.getGeneratedAt(),
                summary,
                saved.getNarrative(),
                aiUsed,
                DISCLAIMER
        );
    }

    public MonthlyReviewSummary buildSummary(UUID userId, YearMonth ym, LocalDate today, String currency) {
        SpendingInsightsResponse spending = spendingInsightService.computeSpendingInsights(
                userId, ym, today, currency);
        MonthlyBudgetProgressResponse budget = budgetService.getMonthlyBudgetProgress(userId, ym.toString());

        boolean hasData = spending.currentIncome().compareTo(BigDecimal.ZERO) > 0
                || spending.currentExpenses().compareTo(BigDecimal.ZERO) > 0;

        List<MonthlyReviewCategoryItem> topCategories = spending.categoryComparisons().stream()
                .filter(c -> c.currentAmount().compareTo(BigDecimal.ZERO) > 0)
                .limit(5)
                .map(c -> new MonthlyReviewCategoryItem(
                        c.categoryName(),
                        c.currentAmount().setScale(2, RoundingMode.HALF_UP),
                        c.sharePercent().setScale(2, RoundingMode.HALF_UP)
                ))
                .toList();

        List<String> highlights = new ArrayList<>();
        List<String> attentionAreas = new ArrayList<>();

        if (spending.savingsRatePercent() != null && spending.currentSavings().compareTo(BigDecimal.ZERO) > 0) {
            highlights.add(String.format(
                    "Saved %s (%s of recorded income).",
                    MoneyFormatter.format(spending.currentSavings(), currency),
                    MoneyFormatter.formatPercent(spending.savingsRatePercent())
            ));
        } else if (spending.currentSavings().compareTo(BigDecimal.ZERO) < 0) {
            attentionAreas.add(String.format(
                    "Recorded expenses exceeded income by %s.",
                    MoneyFormatter.format(spending.currentSavings().abs(), currency)
            ));
        }

        if (budget.configured() && budget.enabled()) {
            if ("EXCEEDED".equals(budget.status())) {
                attentionAreas.add(String.format(
                        "Monthly budget was exceeded (%s spent of %s).",
                        MoneyFormatter.format(budget.spentAmount(), currency),
                        MoneyFormatter.format(budget.budgetAmount(), currency)
                ));
            } else if ("WARNING".equals(budget.status())) {
                attentionAreas.add(String.format(
                        "Monthly budget reached %s utilization.",
                        MoneyFormatter.formatPercent(budget.utilizationPercent())
                ));
            } else {
                highlights.add(String.format(
                        "Stayed within monthly budget (%s used of %s).",
                        MoneyFormatter.formatPercent(budget.utilizationPercent()),
                        MoneyFormatter.format(budget.budgetAmount(), currency)
                ));
            }
        }

        if (spending.expenseDeltaPercent() != null) {
            if (spending.expenseDeltaAmount().compareTo(BigDecimal.ZERO) < 0) {
                highlights.add(String.format(
                        "Spending decreased by %s (%s) vs the prior matching period.",
                        MoneyFormatter.format(spending.expenseDeltaAmount().abs(), currency),
                        MoneyFormatter.formatPercent(spending.expenseDeltaPercent().abs())
                ));
            } else if (spending.expenseDeltaPercent().compareTo(new BigDecimal("15.00")) >= 0) {
                attentionAreas.add(String.format(
                        "Total spending rose %s (%s) vs the prior matching period.",
                        MoneyFormatter.formatPercent(spending.expenseDeltaPercent()),
                        MoneyFormatter.format(spending.expenseDeltaAmount(), currency)
                ));
            }
        }

        for (CategoryComparisonItem c : spending.categoryComparisons().stream().limit(3).toList()) {
            if (c.previousAmount().compareTo(BigDecimal.ZERO) > 0
                    && c.deltaPercent() != null
                    && c.deltaPercent().compareTo(new BigDecimal("25.00")) >= 0
                    && c.deltaAmount().compareTo(new BigDecimal("500.00")) >= 0) {
                attentionAreas.add(String.format(
                        "%s increased by %s (%s).",
                        c.categoryName(),
                        MoneyFormatter.formatPercent(c.deltaPercent()),
                        MoneyFormatter.format(c.deltaAmount(), currency)
                ));
            }
        }

        if (!spending.unusualObservations().isEmpty()) {
            attentionAreas.add(spending.unusualObservations().get(0).explanation());
        }

        var rec = spending.recurringSummary();
        if (rec.commitmentsPercentOfIncome() != null
                && rec.commitmentsPercentOfIncome().compareTo(new BigDecimal("50.00")) >= 0) {
            attentionAreas.add(String.format(
                    "Fixed recurring commitments consume %s of expected monthly recurring income.",
                    MoneyFormatter.formatPercent(rec.commitmentsPercentOfIncome())
            ));
        }

        return new MonthlyReviewSummary(
                ym.toString(),
                currency,
                spending.currentIncome(),
                spending.currentExpenses(),
                spending.currentSavings(),
                spending.savingsRatePercent(),
                budget.configured() && budget.enabled() ? budget.budgetAmount() : null,
                budget.configured() && budget.enabled() ? budget.utilizationPercent() : null,
                rec.monthlyEmiTotal(),
                rec.monthlySubscriptionTotal(),
                rec.totalMonthlyCommitments(),
                topCategories,
                highlights,
                attentionAreas,
                hasData
        );
    }

    private String buildDeterministicFallbackNarrative(MonthlyReviewSummary summary) {
        String currency = summary.preferredCurrency();
        StringBuilder sb = new StringBuilder();
        sb.append("Overview\n");
        sb.append(String.format(
                "For %s, recorded income was %s and expenses were %s, leaving net savings of %s.",
                summary.yearMonth(),
                MoneyFormatter.format(summary.totalIncome(), currency),
                MoneyFormatter.format(summary.totalExpenses(), currency),
                MoneyFormatter.format(summary.netSavings(), currency)
        ));
        if (summary.savingsRatePercent() != null) {
            sb.append(" Savings rate: ").append(MoneyFormatter.formatPercent(summary.savingsRatePercent())).append('.');
        }
        sb.append("\n\nWhat went well\n");
        if (summary.highlights().isEmpty()) {
            sb.append("- Baseline tracking is active for this month.\n");
        } else {
            summary.highlights().forEach(h -> sb.append("- ").append(h).append('\n'));
        }
        sb.append("\nWhat needs attention\n");
        if (summary.attentionAreas().isEmpty()) {
            sb.append("- No major spending spikes or budget overruns detected.\n");
        } else {
            summary.attentionAreas().forEach(a -> sb.append("- ").append(a).append('\n'));
        }
        sb.append("\nNext month note\n");
        sb.append("- Configure VELORA_AI_API_KEY on the server to generate personalized AI narrative reviews.");
        return sb.toString().trim();
    }

    private String serializeSummary(MonthlyReviewSummary summary) {
        try {
            return objectMapper.writeValueAsString(summary);
        } catch (Exception ex) {
            throw new ApiException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "SERIALIZATION_ERROR",
                    "Unable to serialize monthly review summary."
            );
        }
    }

    private String fingerprint(String value) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}
