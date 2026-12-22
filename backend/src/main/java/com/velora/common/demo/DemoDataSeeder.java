package com.velora.common.demo;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.velora.ai.dto.AiDtos.AffordabilityResponse;
import com.velora.ai.dto.AiDtos.MonthlyReviewCategoryItem;
import com.velora.ai.dto.AiDtos.MonthlyReviewSummary;
import com.velora.ai.entity.AiConversation;
import com.velora.ai.entity.AiMessage;
import com.velora.ai.entity.AiMessageRole;
import com.velora.ai.entity.AiMonthlyReview;
import com.velora.ai.repository.AiConversationRepository;
import com.velora.ai.repository.AiMessageRepository;
import com.velora.ai.repository.AiMonthlyReviewRepository;
import com.velora.ai.service.AffordabilityService;
import com.velora.ai.service.AiMonthlyReviewService;
import com.velora.budget.entity.CategoryBudget;
import com.velora.budget.entity.MonthlyBudget;
import com.velora.budget.repository.CategoryBudgetRepository;
import com.velora.budget.repository.MonthlyBudgetRepository;
import com.velora.category.entity.TransactionType;
import com.velora.common.config.DemoProperties;
import com.velora.insights.service.BudgetAlertService;
import com.velora.insights.service.MoneyFormatter;
import com.velora.recurring.entity.RecurrenceFrequency;
import com.velora.recurring.entity.RecurringExpenseKind;
import com.velora.recurring.entity.RecurringExpenseSchedule;
import com.velora.recurring.entity.RecurringIncomeSchedule;
import com.velora.recurring.repository.RecurringExpenseScheduleRepository;
import com.velora.recurring.repository.RecurringIncomeScheduleRepository;
import com.velora.recurring.service.RecurringGenerationService;
import com.velora.transaction.entity.FinancialProfile;
import com.velora.transaction.entity.PaymentMethod;
import com.velora.transaction.entity.Transaction;
import com.velora.transaction.repository.CategorySpendAggregate;
import com.velora.transaction.repository.FinancialProfileRepository;
import com.velora.transaction.repository.TransactionRepository;
import com.velora.transaction.repository.TypeAggregate;
import com.velora.user.entity.User;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Seeds a curated, read-only showcase account with relative-date financial data
 * spanning 3 historical months plus the current month.
 * Re-seeds automatically when a new calendar month rolls over so the live demo never goes stale.
 */
@Component
@ConditionalOnProperty(name = "velora.demo.enabled", havingValue = "true", matchIfMissing = true)
public class DemoDataSeeder {

    private static final Logger log = LoggerFactory.getLogger(DemoDataSeeder.class);

    private static final String DEMO_TIMEZONE = "Asia/Kolkata";
    private static final String DEMO_CURRENCY = "INR";

    // Fixed system category UUIDs seeded in V3__create_financial_core_schema.sql
    private static final UUID CAT_SALARY = UUID.fromString("10000000-0000-4000-8000-000000000001");
    private static final UUID CAT_FREELANCE = UUID.fromString("10000000-0000-4000-8000-000000000002");
    private static final UUID CAT_INVESTMENTS = UUID.fromString("10000000-0000-4000-8000-000000000004");

    private static final UUID CAT_FOOD = UUID.fromString("20000000-0000-4000-8000-000000000001");
    private static final UUID CAT_GROCERIES = UUID.fromString("20000000-0000-4000-8000-000000000002");
    private static final UUID CAT_TRANSPORT = UUID.fromString("20000000-0000-4000-8000-000000000003");
    private static final UUID CAT_SHOPPING = UUID.fromString("20000000-0000-4000-8000-000000000004");
    private static final UUID CAT_ENTERTAINMENT = UUID.fromString("20000000-0000-4000-8000-000000000005");
    private static final UUID CAT_BILLS = UUID.fromString("20000000-0000-4000-8000-000000000006");
    private static final UUID CAT_RENT = UUID.fromString("20000000-0000-4000-8000-000000000007");
    private static final UUID CAT_HEALTH = UUID.fromString("20000000-0000-4000-8000-000000000009");
    private static final UUID CAT_SUBSCRIPTIONS = UUID.fromString("20000000-0000-4000-8000-000000000012");

    private final DemoProperties demoProperties;
    private final UserService userService;
    private final PasswordEncoder passwordEncoder;
    private final FinancialProfileRepository financialProfileRepository;
    private final TransactionRepository transactionRepository;
    private final MonthlyBudgetRepository monthlyBudgetRepository;
    private final CategoryBudgetRepository categoryBudgetRepository;
    private final RecurringIncomeScheduleRepository recurringIncomeRepository;
    private final RecurringExpenseScheduleRepository recurringExpenseRepository;
    private final RecurringGenerationService recurringGenerationService;
    private final BudgetAlertService budgetAlertService;
    private final AiMonthlyReviewService aiMonthlyReviewService;
    private final AiMonthlyReviewRepository aiMonthlyReviewRepository;
    private final AiConversationRepository aiConversationRepository;
    private final AiMessageRepository aiMessageRepository;
    private final AffordabilityService affordabilityService;
    private final ObjectMapper objectMapper;
    private final JdbcTemplate jdbcTemplate;
    private final TransactionTemplate transactionTemplate;

    public DemoDataSeeder(
            DemoProperties demoProperties,
            UserService userService,
            PasswordEncoder passwordEncoder,
            FinancialProfileRepository financialProfileRepository,
            TransactionRepository transactionRepository,
            MonthlyBudgetRepository monthlyBudgetRepository,
            CategoryBudgetRepository categoryBudgetRepository,
            RecurringIncomeScheduleRepository recurringIncomeRepository,
            RecurringExpenseScheduleRepository recurringExpenseRepository,
            RecurringGenerationService recurringGenerationService,
            BudgetAlertService budgetAlertService,
            AiMonthlyReviewService aiMonthlyReviewService,
            AiMonthlyReviewRepository aiMonthlyReviewRepository,
            AiConversationRepository aiConversationRepository,
            AiMessageRepository aiMessageRepository,
            AffordabilityService affordabilityService,
            ObjectMapper objectMapper,
            JdbcTemplate jdbcTemplate,
            TransactionTemplate transactionTemplate
    ) {
        this.demoProperties = demoProperties;
        this.userService = userService;
        this.passwordEncoder = passwordEncoder;
        this.financialProfileRepository = financialProfileRepository;
        this.transactionRepository = transactionRepository;
        this.monthlyBudgetRepository = monthlyBudgetRepository;
        this.categoryBudgetRepository = categoryBudgetRepository;
        this.recurringIncomeRepository = recurringIncomeRepository;
        this.recurringExpenseRepository = recurringExpenseRepository;
        this.recurringGenerationService = recurringGenerationService;
        this.budgetAlertService = budgetAlertService;
        this.aiMonthlyReviewService = aiMonthlyReviewService;
        this.aiMonthlyReviewRepository = aiMonthlyReviewRepository;
        this.aiConversationRepository = aiConversationRepository;
        this.aiMessageRepository = aiMessageRepository;
        this.affordabilityService = affordabilityService;
        this.objectMapper = objectMapper;
        this.jdbcTemplate = jdbcTemplate;
        this.transactionTemplate = transactionTemplate;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void seedOnStartup() {
        try {
            seedIfNeeded();
        } catch (Exception ex) {
            log.error("Failed to seed read-only demo account.", ex);
        }
    }

    public void seedIfNeeded() {
        if (!demoProperties.isEnabled() || demoProperties.getNormalizedEmail().isEmpty()) {
            return;
        }

        LocalDate today = LocalDate.now(ZoneId.of(DEMO_TIMEZONE));
        YearMonth currentMonth = YearMonth.from(today);

        User demoUser = ensureDemoUser();
        UUID userId = demoUser.getId();

        boolean alreadySeededForMonth = financialProfileRepository.findByUserId(userId).isPresent()
                && monthlyBudgetRepository.findByUserIdAndYearMonth(userId, currentMonth.toString()).isPresent();

        if (alreadySeededForMonth) {
            log.info("Read-only demo account already seeded for {}.", currentMonth);
            return;
        }

        log.info("Seeding read-only demo account for {}...", currentMonth);
        transactionTemplate.executeWithoutResult(status -> {
            clearDemoFinancialData(userId);
            seedFinancialData(userId, today, currentMonth);
        });

        // Generate real deterministic notifications, cached AI review, and sample AI chats
        budgetAlertService.evaluateForUser(userId, today, DEMO_CURRENCY);
        transactionTemplate.executeWithoutResult(status -> seedAiPreviews(userId, today, currentMonth));
        log.info("Read-only demo account seeding completed for {}.", currentMonth);
    }

    private User ensureDemoUser() {
        return userService.findByNormalizedEmail(demoProperties.getNormalizedEmail())
                .orElseGet(() -> {
                    String rawPassword = demoProperties.isPasswordLoginEnabled()
                            ? demoProperties.getPassword()
                            : (UUID.randomUUID().toString() + UUID.randomUUID().toString()).replace("-", "");
                    String passwordHash = passwordEncoder.encode(rawPassword);
                    return userService.createUserWithDefaultPreferences(
                            demoProperties.getFullName(),
                            demoProperties.getNormalizedEmail(),
                            passwordHash
                    );
                });
    }

    private void clearDemoFinancialData(UUID userId) {
        // Delete in FK-safe order while preserving users, user_preferences, and refresh_tokens
        jdbcTemplate.update(
                "DELETE FROM ai_messages WHERE conversation_id IN (SELECT id FROM ai_conversations WHERE user_id = ?)",
                userId
        );
        jdbcTemplate.update("DELETE FROM ai_conversations WHERE user_id = ?", userId);
        jdbcTemplate.update("DELETE FROM ai_monthly_reviews WHERE user_id = ?", userId);
        jdbcTemplate.update("DELETE FROM notifications WHERE user_id = ?", userId);
        jdbcTemplate.update("DELETE FROM recurring_occurrences WHERE user_id = ?", userId);
        jdbcTemplate.update("DELETE FROM transactions WHERE user_id = ?", userId);
        jdbcTemplate.update("DELETE FROM recurring_income_schedules WHERE user_id = ?", userId);
        jdbcTemplate.update("DELETE FROM recurring_expense_schedules WHERE user_id = ?", userId);
        jdbcTemplate.update("DELETE FROM category_budgets WHERE user_id = ?", userId);
        jdbcTemplate.update("DELETE FROM monthly_budgets WHERE user_id = ?", userId);
        jdbcTemplate.update("DELETE FROM financial_profiles WHERE user_id = ?", userId);
    }

    private void seedFinancialData(UUID userId, LocalDate today, YearMonth currentMonth) {
        YearMonth m3 = currentMonth.minusMonths(3);
        YearMonth m2 = currentMonth.minusMonths(2);
        YearMonth m1 = currentMonth.minusMonths(1);
        LocalDate startDate = m3.atDay(1);

        // 1. Opening balance & low-balance threshold
        FinancialProfile profile = new FinancialProfile(userId, money("48500.00"), startDate);
        profile.setLowBalanceThreshold(money("20000.00"));
        financialProfileRepository.saveAndFlush(profile);

        // 2. Recurring income schedules (active)
        RecurringIncomeSchedule salary = recurringIncomeRepository.saveAndFlush(
                new RecurringIncomeSchedule(
                        userId, "Monthly Salary", money("85000.00"), CAT_SALARY,
                        1, PaymentMethod.BANK_TRANSFER, startDate, null
                )
        );
        RecurringIncomeSchedule retainer = recurringIncomeRepository.saveAndFlush(
                new RecurringIncomeSchedule(
                        userId, "Design Retainer", money("15000.00"), CAT_FREELANCE,
                        25, PaymentMethod.BANK_TRANSFER, m2.atDay(1), null
                )
        );

        // 3. Recurring expense schedules (EMIs & subscriptions)
        RecurringExpenseSchedule carEmi = recurringExpenseRepository.saveAndFlush(
                new RecurringExpenseSchedule(
                        userId, RecurringExpenseKind.EMI, "Car Loan EMI", "HDFC Bank",
                        money("12500.00"), CAT_BILLS, RecurrenceFrequency.MONTHLY, 5, null,
                        PaymentMethod.BANK_TRANSFER, startDate, null, 48
                )
        );
        RecurringExpenseSchedule phoneEmi = recurringExpenseRepository.saveAndFlush(
                new RecurringExpenseSchedule(
                        userId, RecurringExpenseKind.EMI, "Phone No-Cost EMI", "Axis Bank",
                        money("3499.00"), CAT_SHOPPING, RecurrenceFrequency.MONTHLY, 28, null,
                        PaymentMethod.CREDIT_CARD, m2.atDay(1), null, 12
                )
        );
        RecurringExpenseSchedule netflix = recurringExpenseRepository.saveAndFlush(
                new RecurringExpenseSchedule(
                        userId, RecurringExpenseKind.SUBSCRIPTION, "Netflix Standard", "Netflix",
                        money("649.00"), CAT_SUBSCRIPTIONS, RecurrenceFrequency.MONTHLY, 12, null,
                        PaymentMethod.CREDIT_CARD, startDate, null, null
                )
        );
        RecurringExpenseSchedule spotify = recurringExpenseRepository.saveAndFlush(
                new RecurringExpenseSchedule(
                        userId, RecurringExpenseKind.SUBSCRIPTION, "Spotify Family", "Spotify",
                        money("179.00"), CAT_SUBSCRIPTIONS, RecurrenceFrequency.MONTHLY, 18, null,
                        PaymentMethod.UPI, startDate, null, null
                )
        );
        RecurringExpenseSchedule cloudStorage = recurringExpenseRepository.saveAndFlush(
                new RecurringExpenseSchedule(
                        userId, RecurringExpenseKind.SUBSCRIPTION, "Google One 2TB", "Google",
                        money("650.00"), CAT_SUBSCRIPTIONS, RecurrenceFrequency.MONTHLY, 26, null,
                        PaymentMethod.DEBIT_CARD, startDate, null, null
                )
        );
        RecurringExpenseSchedule gym = recurringExpenseRepository.saveAndFlush(
                new RecurringExpenseSchedule(
                        userId, RecurringExpenseKind.SUBSCRIPTION, "Cult.fit Membership", "Cult.fit",
                        money("1500.00"), CAT_HEALTH, RecurrenceFrequency.MONTHLY, 3, null,
                        PaymentMethod.UPI, startDate, null, null
                )
        );

        // Generate real recurring occurrences and linked transactions up to today
        recurringGenerationService.processIncomeSchedule(salary, today);
        recurringGenerationService.processIncomeSchedule(retainer, today);
        recurringGenerationService.processExpenseSchedule(carEmi, today);
        recurringGenerationService.processExpenseSchedule(phoneEmi, today);
        recurringGenerationService.processExpenseSchedule(netflix, today);
        recurringGenerationService.processExpenseSchedule(spotify, today);
        recurringGenerationService.processExpenseSchedule(cloudStorage, today);
        recurringGenerationService.processExpenseSchedule(gym, today);

        // 4. Historical discretionary transactions (3 full months)
        seedHistoricalMonth(userId, m3, new BigDecimal("0.92"));
        seedHistoricalMonth(userId, m2, new BigDecimal("1.00"));
        seedHistoricalMonth(userId, m1, new BigDecimal("1.04"));

        // Occasional extra income in historical months
        addTx(userId, TransactionType.INCOME, "3200.00", "Mutual fund dividend", CAT_INVESTMENTS,
                PaymentMethod.BANK_TRANSFER, "Zerodha Coin", m2.atDay(14), null);
        addTx(userId, TransactionType.INCOME, "8500.00", "Weekend UI audit", CAT_FREELANCE,
                PaymentMethod.UPI, "Studio North", m1.atDay(19), null);

        // 5. Current month transactions (clamped to <= today so nothing is future-dated)
        BigDecimal foodTotal = BigDecimal.ZERO;
        BigDecimal shoppingTotal = BigDecimal.ZERO;
        BigDecimal groceriesTotal = BigDecimal.ZERO;
        BigDecimal transportTotal = BigDecimal.ZERO;
        BigDecimal entertainmentTotal = BigDecimal.ZERO;
        BigDecimal totalMonthExpenses = BigDecimal.ZERO;

        totalMonthExpenses = totalMonthExpenses.add(
                addTx(userId, TransactionType.EXPENSE, "18000.00", "Apartment rent", CAT_RENT,
                        PaymentMethod.BANK_TRANSFER, "Prestige Residency", dayClamped(currentMonth, 2, today), null)
        );
        totalMonthExpenses = totalMonthExpenses.add(
                addTx(userId, TransactionType.EXPENSE, "2150.00", "Electricity bill", CAT_BILLS,
                        PaymentMethod.UPI, "BESCOM", dayClamped(currentMonth, 6, today), null)
        );
        totalMonthExpenses = totalMonthExpenses.add(
                addTx(userId, TransactionType.EXPENSE, "999.00", "Fiber broadband", CAT_BILLS,
                        PaymentMethod.UPI, "Airtel Xstream", dayClamped(currentMonth, 7, today), null)
        );

        // Groceries
        groceriesTotal = groceriesTotal.add(
                addTx(userId, TransactionType.EXPENSE, "3240.00", "Monthly pantry restock", CAT_GROCERIES,
                        PaymentMethod.UPI, "BigBasket", dayClamped(currentMonth, 1, today), null)
        );
        groceriesTotal = groceriesTotal.add(
                addTx(userId, TransactionType.EXPENSE, "1680.00", "Fresh produce & dairy", CAT_GROCERIES,
                        PaymentMethod.UPI, "Blinkit", dayClamped(currentMonth, 9, today), null)
        );
        totalMonthExpenses = totalMonthExpenses.add(groceriesTotal);

        // Food & Dining (elevated so category budget triggers EXCEEDED & unusual insight!)
        foodTotal = foodTotal.add(
                addTx(userId, TransactionType.EXPENSE, "1450.00", "Team lunch", CAT_FOOD,
                        PaymentMethod.CREDIT_CARD, "Third Wave Kitchen", dayClamped(currentMonth, 3, today), null)
        );
        foodTotal = foodTotal.add(
                addTx(userId, TransactionType.EXPENSE, "860.00", "Weekday dinner order", CAT_FOOD,
                        PaymentMethod.UPI, "Swiggy", dayClamped(currentMonth, 5, today), null)
        );
        foodTotal = foodTotal.add(
                addTx(userId, TransactionType.EXPENSE, "2650.00", "Weekend family dinner", CAT_FOOD,
                        PaymentMethod.CREDIT_CARD, "Burma Burma", dayClamped(currentMonth, 11, today), null)
        );
        foodTotal = foodTotal.add(
                addTx(userId, TransactionType.EXPENSE, "1120.00", "Coffee & brunch", CAT_FOOD,
                        PaymentMethod.UPI, "Blue Tokai", dayClamped(currentMonth, 14, today), null)
        );
        foodTotal = foodTotal.add(
                addTx(userId, TransactionType.EXPENSE, "2180.00", "Friends catch-up dinner", CAT_FOOD,
                        PaymentMethod.CREDIT_CARD, "Truffles", today, null)
        );
        totalMonthExpenses = totalMonthExpenses.add(foodTotal);

        // Transport
        transportTotal = transportTotal.add(
                addTx(userId, TransactionType.EXPENSE, "1400.00", "Metro smart card top-up", CAT_TRANSPORT,
                        PaymentMethod.UPI, "Namma Metro", dayClamped(currentMonth, 4, today), null)
        );
        transportTotal = transportTotal.add(
                addTx(userId, TransactionType.EXPENSE, "1850.00", "Airport cab & commutes", CAT_TRANSPORT,
                        PaymentMethod.WALLET, "Uber", dayClamped(currentMonth, 10, today), null)
        );
        totalMonthExpenses = totalMonthExpenses.add(transportTotal);

        // Shopping (around ~85% warning range)
        shoppingTotal = shoppingTotal.add(
                addTx(userId, TransactionType.EXPENSE, "2890.00", "Running shoes", CAT_SHOPPING,
                        PaymentMethod.CREDIT_CARD, "Myntra", dayClamped(currentMonth, 8, today), null)
        );
        shoppingTotal = shoppingTotal.add(
                addTx(userId, TransactionType.EXPENSE, "2210.00", "Desk lamp & cables", CAT_SHOPPING,
                        PaymentMethod.DEBIT_CARD, "Amazon", dayClamped(currentMonth, 15, today), null)
        );
        totalMonthExpenses = totalMonthExpenses.add(shoppingTotal);

        // Entertainment & Health
        entertainmentTotal = entertainmentTotal.add(
                addTx(userId, TransactionType.EXPENSE, "980.00", "Movie tickets & snacks", CAT_ENTERTAINMENT,
                        PaymentMethod.CREDIT_CARD, "PVR Cinemas", dayClamped(currentMonth, 13, today), null)
        );
        totalMonthExpenses = totalMonthExpenses.add(entertainmentTotal);
        totalMonthExpenses = totalMonthExpenses.add(
                addTx(userId, TransactionType.EXPENSE, "640.00", "Pharmacy essentials", CAT_HEALTH,
                        PaymentMethod.CASH, "Apollo Pharmacy", dayClamped(currentMonth, 16, today), null)
        );

        transactionRepository.flush();

        // Read exact totals via scoped aggregate queries (including generated recurring transactions)
        BigDecimal totalBudgetSpent = transactionRepository
                .aggregateTotalsByTypeInDateRange(userId, currentMonth.atDay(1), today)
                .stream()
                .filter(agg -> agg.type() == TransactionType.EXPENSE)
                .map(TypeAggregate::totalAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal shoppingTotalWithRecurring = transactionRepository
                .aggregateTotalsByCategoryInDateRange(
                        userId, TransactionType.EXPENSE, currentMonth.atDay(1), today)
                .stream()
                .filter(agg -> CAT_SHOPPING.equals(agg.categoryId()))
                .map(CategorySpendAggregate::totalAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        // 6. Monthly budgets (history + current calibrated around ~86% warning so dashboard looks vibrant)
        monthlyBudgetRepository.saveAndFlush(new MonthlyBudget(userId, m3.toString(), money("52000.00"), true));
        monthlyBudgetRepository.saveAndFlush(new MonthlyBudget(userId, m2.toString(), money("54000.00"), true));
        monthlyBudgetRepository.saveAndFlush(new MonthlyBudget(userId, m1.toString(), money("55000.00"), true));

        BigDecimal calibratedBudget = totalBudgetSpent
                .divide(new BigDecimal("0.86"), 0, RoundingMode.HALF_UP)
                .divide(new BigDecimal("1000"), 0, RoundingMode.CEILING)
                .multiply(new BigDecimal("1000"))
                .max(money("55000.00"));
        monthlyBudgetRepository.saveAndFlush(
                new MonthlyBudget(userId, currentMonth.toString(), calibratedBudget, true)
        );

        // 7. Category budgets for current month (mix of Exceeded, Warning, and Normal)
        categoryBudgetRepository.saveAndFlush(new CategoryBudget(
                userId, currentMonth.toString(), CAT_FOOD,
                roundBudget(foodTotal.multiply(new BigDecimal("0.90")), money("6000.00"))
        ));
        categoryBudgetRepository.saveAndFlush(new CategoryBudget(
                userId, currentMonth.toString(), CAT_SHOPPING,
                roundBudget(shoppingTotalWithRecurring
                        .divide(new BigDecimal("0.85"), 2, RoundingMode.HALF_UP), money("6000.00"))
        ));
        categoryBudgetRepository.saveAndFlush(new CategoryBudget(
                userId, currentMonth.toString(), CAT_GROCERIES, money("7500.00")
        ));
        categoryBudgetRepository.saveAndFlush(new CategoryBudget(
                userId, currentMonth.toString(), CAT_TRANSPORT, money("6000.00")
        ));
        categoryBudgetRepository.saveAndFlush(new CategoryBudget(
                userId, currentMonth.toString(), CAT_ENTERTAINMENT, money("3000.00")
        ));
    }

    private void seedHistoricalMonth(UUID userId, YearMonth ym, BigDecimal factor) {
        addTx(userId, TransactionType.EXPENSE, scale("18000.00", BigDecimal.ONE), "Apartment rent",
                CAT_RENT, PaymentMethod.BANK_TRANSFER, "Prestige Residency", ym.atDay(2), null);
        addTx(userId, TransactionType.EXPENSE, scale("3100.00", factor), "Supermarket groceries",
                CAT_GROCERIES, PaymentMethod.UPI, "DMart", ym.atDay(4), null);
        addTx(userId, TransactionType.EXPENSE, scale("1950.00", factor), "Vegetables & essentials",
                CAT_GROCERIES, PaymentMethod.UPI, "BigBasket", ym.atDay(17), null);
        addTx(userId, TransactionType.EXPENSE, scale("1900.00", factor), "Electricity bill",
                CAT_BILLS, PaymentMethod.UPI, "BESCOM", ym.atDay(6), null);
        addTx(userId, TransactionType.EXPENSE, scale("999.00", BigDecimal.ONE), "Fiber broadband",
                CAT_BILLS, PaymentMethod.UPI, "Airtel Xstream", ym.atDay(7), null);
        addTx(userId, TransactionType.EXPENSE, scale("1400.00", factor), "Metro & fuel",
                CAT_TRANSPORT, PaymentMethod.DEBIT_CARD, "IndianOil", ym.atDay(9), null);
        addTx(userId, TransactionType.EXPENSE, scale("1150.00", factor), "City cab rides",
                CAT_TRANSPORT, PaymentMethod.WALLET, "Uber", ym.atDay(21), null);
        addTx(userId, TransactionType.EXPENSE, scale("1650.00", factor), "Dining out",
                CAT_FOOD, PaymentMethod.CREDIT_CARD, "Swiggy", ym.atDay(10), null);
        addTx(userId, TransactionType.EXPENSE, scale("1950.00", factor), "Weekend restaurant",
                CAT_FOOD, PaymentMethod.CREDIT_CARD, "Toit", ym.atDay(19), null);
        addTx(userId, TransactionType.EXPENSE, scale("1200.00", factor), "Lunch & cafes",
                CAT_FOOD, PaymentMethod.UPI, "Zomato", ym.atDay(26), null);
        addTx(userId, TransactionType.EXPENSE, scale("3400.00", factor), "Clothing & homeware",
                CAT_SHOPPING, PaymentMethod.CREDIT_CARD, "Amazon", ym.atDay(15), null);
        addTx(userId, TransactionType.EXPENSE, scale("1100.00", factor), "Movie night & outing",
                CAT_ENTERTAINMENT, PaymentMethod.UPI, "BookMyShow", ym.atDay(22), null);
        addTx(userId, TransactionType.EXPENSE, scale("750.00", factor), "Pharmacy & checkup",
                CAT_HEALTH, PaymentMethod.CASH, "Apollo Pharmacy", ym.atDay(24), null);
    }

    private void seedAiPreviews(UUID userId, LocalDate today, YearMonth currentMonth) {
        MonthlyReviewSummary summary = aiMonthlyReviewService.buildSummary(
                userId, currentMonth, today, DEMO_CURRENCY
        );
        String summaryJson = toJson(summary);
        String fingerprint = sha256Hex(summaryJson);

        String topCatLine = summary.topCategories().isEmpty()
                ? "Your expense tracking has started for this month."
                : summary.topCategories().stream()
                        .limit(3)
                        .map(c -> c.categoryName() + " (" + MoneyFormatter.format(c.amount(), DEMO_CURRENCY)
                                + ", " + MoneyFormatter.formatPercent(c.sharePercent()) + ")")
                        .reduce((a, b) -> a + ", " + b)
                        .orElse("");

        String savingsLine = summary.savingsRatePercent() != null
                ? "leaving net savings of " + MoneyFormatter.format(summary.netSavings(), DEMO_CURRENCY)
                        + " (" + MoneyFormatter.formatPercent(summary.savingsRatePercent()) + " savings rate)."
                : "with net balance movement of " + MoneyFormatter.format(summary.netSavings(), DEMO_CURRENCY) + ".";

        String narrative = String.join("\n\n",
                "Overview\nFor " + currentMonth + ", your recorded income stands at "
                        + MoneyFormatter.format(summary.totalIncome(), DEMO_CURRENCY)
                        + " and expenses at " + MoneyFormatter.format(summary.totalExpenses(), DEMO_CURRENCY)
                        + ", " + savingsLine,
                "Top Spending Drivers\n" + topCatLine + ". Fixed recurring commitments (EMIs and subscriptions) "
                        + "currently total " + MoneyFormatter.format(summary.totalRecurringCommitments(), DEMO_CURRENCY) + "/month.",
                "What Needs Attention\n"
                        + (summary.attentionAreas().isEmpty()
                                ? "- Spending is tracking steadily against your plan."
                                : String.join("\n", summary.attentionAreas().stream().map(a -> "- " + a).toList())),
                "Next Step\n- Trimming discretionary dining orders and reviewing upcoming subscription renewals can widen your monthly cushion."
        );

        aiMonthlyReviewRepository.saveAndFlush(new AiMonthlyReview(
                userId, currentMonth.toString(), fingerprint, summaryJson, narrative, "demo-sample"
        ));

        // Sample Conversation 1: Spending breakdown
        AiConversation c1 = aiConversationRepository.saveAndFlush(
                new AiConversation(userId, "Where is most of my money going?")
        );
        aiMessageRepository.saveAndFlush(new AiMessage(
                c1.getId(), AiMessageRole.USER,
                "Where is most of my money going this month?", null
        ));
        aiMessageRepository.saveAndFlush(new AiMessage(
                c1.getId(), AiMessageRole.ASSISTANT,
                "So far in " + currentMonth + ", you have spent "
                        + MoneyFormatter.format(summary.totalExpenses(), DEMO_CURRENCY)
                        + ". Your largest categories are " + topCatLine + ".\n\n"
                        + "Your recurring commitments total "
                        + MoneyFormatter.format(summary.totalRecurringCommitments(), DEMO_CURRENCY)
                        + "/month (" + MoneyFormatter.format(summary.recurringEmiTotal(), DEMO_CURRENCY)
                        + " in EMIs and " + MoneyFormatter.format(summary.recurringSubscriptionTotal(), DEMO_CURRENCY)
                        + " in subscriptions).",
                null
        ));
        aiMessageRepository.saveAndFlush(new AiMessage(
                c1.getId(), AiMessageRole.USER,
                "What is one practical change I can make?", null
        ));
        MonthlyReviewCategoryItem topDiscretionary = summary.topCategories().stream()
                .filter(c -> !"Rent".equalsIgnoreCase(c.categoryName()))
                .findFirst()
                .orElse(null);
        String adviceText = topDiscretionary != null
                ? "Outside of fixed rent, " + topDiscretionary.categoryName() + " is your biggest expense at "
                        + MoneyFormatter.format(topDiscretionary.amount(), DEMO_CURRENCY)
                        + " (" + MoneyFormatter.formatPercent(topDiscretionary.sharePercent())
                        + " of spending). Capping weekly discretionary orders there is the fastest way to protect your monthly budget."
                : "Review your recurring subscriptions and keep discretionary dining within a weekly cap.";
        aiMessageRepository.saveAndFlush(new AiMessage(
                c1.getId(), AiMessageRole.ASSISTANT, adviceText, null
        ));

        // Sample Conversation 2: Affordability check with REAL deterministic AffordabilityCard metadata
        AffordabilityResponse laptopCheck = affordabilityService.analyze(
                userId, money("45000.00"), "Laptop", currentMonth, today, DEMO_CURRENCY
        );
        AiConversation c2 = aiConversationRepository.saveAndFlush(
                new AiConversation(userId, "Can I afford a ₹45,000 laptop?")
        );
        aiMessageRepository.saveAndFlush(new AiMessage(
                c2.getId(), AiMessageRole.USER,
                "Can I afford to buy a laptop worth ₹45,000?", null
        ));
        String laptopReply = "Deterministic affordability status: " + laptopCheck.status().replace('_', ' ')
                + ".\n\nYour current tracked balance is "
                + MoneyFormatter.format(laptopCheck.currentTrackedBalance(), DEMO_CURRENCY)
                + ", which would become "
                + MoneyFormatter.format(laptopCheck.balanceAfterPurchase(), DEMO_CURRENCY)
                + " immediately after a ₹45,000 purchase."
                + (laptopCheck.projectedMonthEndBalanceAfter() != null
                        ? " After accounting for upcoming recurring payments ("
                                + MoneyFormatter.format(laptopCheck.upcomingRecurringExpenses(), DEMO_CURRENCY)
                                + ") and estimated variable spending, your projected month-end balance would be "
                                + MoneyFormatter.format(laptopCheck.projectedMonthEndBalanceAfter(), DEMO_CURRENCY) + "."
                        : "");
        aiMessageRepository.saveAndFlush(new AiMessage(
                c2.getId(),
                AiMessageRole.ASSISTANT,
                laptopReply,
                toJson(Map.of("affordability", laptopCheck))
        ));
    }

    private BigDecimal addTx(
            UUID userId,
            TransactionType type,
            String amount,
            String description,
            UUID categoryId,
            PaymentMethod method,
            String merchant,
            LocalDate date,
            String notes
    ) {
        BigDecimal value = money(amount);
        transactionRepository.save(new Transaction(
                userId, type, value, description, categoryId, method, merchant, date, notes
        ));
        return value;
    }

    private static LocalDate dayClamped(YearMonth ym, int day, LocalDate today) {
        LocalDate candidate = ym.atDay(Math.min(day, ym.lengthOfMonth()));
        return candidate.isAfter(today) ? today : candidate;
    }

    private static String scale(String base, BigDecimal factor) {
        return money(base).multiply(factor)
                .divide(new BigDecimal("10"), 0, RoundingMode.HALF_UP)
                .multiply(new BigDecimal("10"))
                .setScale(2, RoundingMode.HALF_UP)
                .toPlainString();
    }

    private static BigDecimal roundBudget(BigDecimal raw, BigDecimal minFloor) {
        BigDecimal rounded = raw.divide(new BigDecimal("500"), 0, RoundingMode.HALF_UP)
                .multiply(new BigDecimal("500"))
                .setScale(2, RoundingMode.HALF_UP);
        return rounded.compareTo(minFloor) < 0 ? minFloor : rounded;
    }

    private static BigDecimal money(String amount) {
        return new BigDecimal(amount).setScale(2, RoundingMode.HALF_UP);
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to serialize demo preview JSON", ex);
        }
    }

    private static String sha256Hex(String value) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}
