package com.velora.recurring.service;

import com.velora.category.entity.Category;
import com.velora.category.entity.TransactionType;
import com.velora.category.service.CategoryService;
import com.velora.common.exception.ApiException;
import com.velora.recurring.dto.CreateRecurringExpenseRequest;
import com.velora.recurring.dto.CreateRecurringIncomeRequest;
import com.velora.recurring.dto.RecurringExpenseResponse;
import com.velora.recurring.dto.RecurringIncomeResponse;
import com.velora.recurring.dto.UpcomingRecurringResponse;
import com.velora.recurring.dto.UpcomingRecurringResponse.UpcomingItem;
import com.velora.recurring.dto.UpdateRecurringExpenseRequest;
import com.velora.recurring.dto.UpdateRecurringIncomeRequest;
import com.velora.recurring.entity.RecurrenceFrequency;
import com.velora.recurring.entity.RecurringExpenseKind;
import com.velora.recurring.entity.RecurringExpenseSchedule;
import com.velora.recurring.entity.RecurringIncomeSchedule;
import com.velora.recurring.entity.RecurringScheduleStatus;
import com.velora.recurring.entity.RecurringSourceType;
import com.velora.recurring.repository.RecurringExpenseScheduleRepository;
import com.velora.recurring.repository.RecurringIncomeScheduleRepository;
import com.velora.recurring.repository.RecurringOccurrenceRepository;
import com.velora.transaction.entity.PaymentMethod;
import com.velora.user.dto.UserProfileResponse;
import com.velora.user.service.UserService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RecurringScheduleService {

    private static final BigDecimal ZERO_MONEY = BigDecimal.ZERO.setScale(2, RoundingMode.UNNECESSARY);

    private final RecurringIncomeScheduleRepository incomeRepository;
    private final RecurringExpenseScheduleRepository expenseRepository;
    private final RecurringOccurrenceRepository occurrenceRepository;
    private final RecurringGenerationService generationService;
    private final CategoryService categoryService;
    private final UserService userService;

    public RecurringScheduleService(
            RecurringIncomeScheduleRepository incomeRepository,
            RecurringExpenseScheduleRepository expenseRepository,
            RecurringOccurrenceRepository occurrenceRepository,
            RecurringGenerationService generationService,
            CategoryService categoryService,
            UserService userService
    ) {
        this.incomeRepository = incomeRepository;
        this.expenseRepository = expenseRepository;
        this.occurrenceRepository = occurrenceRepository;
        this.generationService = generationService;
        this.categoryService = categoryService;
        this.userService = userService;
    }

    // ---- Recurring Income ----

    @Transactional
    public RecurringIncomeResponse createIncomeSchedule(UUID userId, CreateRecurringIncomeRequest request) {
        userService.findActiveUserById(userId);
        validateDateRange(request.startDate(), request.endDate());
        Category category = categoryService.requireAccessibleCategoryForType(
                userId, request.categoryId(), TransactionType.INCOME);

        RecurringIncomeSchedule saved = incomeRepository.saveAndFlush(new RecurringIncomeSchedule(
                userId,
                request.name(),
                request.expectedAmount(),
                category.getId(),
                request.expectedDayOfMonth(),
                request.paymentMethod() != null ? request.paymentMethod() : PaymentMethod.BANK_TRANSFER,
                request.startDate(),
                request.endDate()
        ));

        LocalDate today = generationService.todayForUser(userId);
        if (!saved.getStartDate().isAfter(today)) {
            generationService.processIncomeSchedule(saved, today);
        }
        return toIncomeResponse(saved, category.getName(), today);
    }

    @Transactional(readOnly = true)
    public List<RecurringIncomeResponse> listIncomeSchedules(UUID userId) {
        userService.findActiveUserById(userId);
        LocalDate today = generationService.todayForUser(userId);
        List<RecurringIncomeSchedule> schedules = incomeRepository.findByUserIdOrderByCreatedAtDesc(userId);
        Set<UUID> catIds = new HashSet<>();
        schedules.forEach(s -> catIds.add(s.getCategoryId()));
        Map<UUID, String> names = categoryService.getCategoryNamesByIds(userId, catIds);
        return schedules.stream()
                .map(s -> toIncomeResponse(s, names.getOrDefault(s.getCategoryId(), "Uncategorized"), today))
                .toList();
    }

    @Transactional(readOnly = true)
    public RecurringIncomeResponse getIncomeSchedule(UUID userId, UUID id) {
        userService.findActiveUserById(userId);
        RecurringIncomeSchedule schedule = requireIncomeSchedule(userId, id);
        Map<UUID, String> names = categoryService.getCategoryNamesByIds(userId, List.of(schedule.getCategoryId()));
        return toIncomeResponse(
                schedule,
                names.getOrDefault(schedule.getCategoryId(), "Uncategorized"),
                generationService.todayForUser(userId)
        );
    }

    @Transactional
    public RecurringIncomeResponse updateIncomeSchedule(UUID userId, UUID id, UpdateRecurringIncomeRequest request) {
        userService.findActiveUserById(userId);
        RecurringIncomeSchedule schedule = requireIncomeSchedule(userId, id);
        ensureNotCancelled(schedule.getStatus());

        if (request.name() != null) {
            requireNotBlank(request.name(), "Income name cannot be blank.");
            schedule.setName(request.name());
        }
        if (request.expectedAmount() != null) {
            schedule.setExpectedAmount(request.expectedAmount());
        }
        if (request.categoryId() != null) {
            Category cat = categoryService.requireAccessibleCategoryForType(
                    userId, request.categoryId(), TransactionType.INCOME);
            schedule.setCategoryId(cat.getId());
        }
        if (request.expectedDayOfMonth() != null) {
            schedule.setExpectedDayOfMonth(request.expectedDayOfMonth());
        }
        if (request.paymentMethod() != null) {
            schedule.setPaymentMethod(request.paymentMethod());
        }
        if (request.startDate() != null) {
            schedule.setStartDate(request.startDate());
        }
        if (Boolean.TRUE.equals(request.clearEndDate())) {
            schedule.setEndDate(null);
        } else if (request.endDate() != null) {
            schedule.setEndDate(request.endDate());
        }
        validateDateRange(schedule.getStartDate(), schedule.getEndDate());

        RecurringIncomeSchedule saved = incomeRepository.saveAndFlush(schedule);
        Map<UUID, String> names = categoryService.getCategoryNamesByIds(userId, List.of(saved.getCategoryId()));
        return toIncomeResponse(
                saved,
                names.getOrDefault(saved.getCategoryId(), "Uncategorized"),
                generationService.todayForUser(userId)
        );
    }

    @Transactional
    public RecurringIncomeResponse changeIncomeStatus(UUID userId, UUID id, RecurringScheduleStatus targetStatus) {
        userService.findActiveUserById(userId);
        RecurringIncomeSchedule schedule = requireIncomeSchedule(userId, id);
        validateStatusTransition(schedule.getStatus(), targetStatus);
        schedule.setStatus(targetStatus);
        RecurringIncomeSchedule saved = incomeRepository.saveAndFlush(schedule);
        Map<UUID, String> names = categoryService.getCategoryNamesByIds(userId, List.of(saved.getCategoryId()));
        return toIncomeResponse(
                saved,
                names.getOrDefault(saved.getCategoryId(), "Uncategorized"),
                generationService.todayForUser(userId)
        );
    }

    // ---- Recurring Expenses (EMI & Subscriptions) ----

    @Transactional
    public RecurringExpenseResponse createExpenseSchedule(UUID userId, CreateRecurringExpenseRequest request) {
        userService.findActiveUserById(userId);
        validateDateRange(request.startDate(), request.endDate());

        RecurrenceFrequency frequency = request.frequency() != null
                ? request.frequency()
                : RecurrenceFrequency.MONTHLY;
        Integer billingMonth = validateExpenseScheduleRules(
                request.kind(),
                frequency,
                request.billingMonth(),
                request.totalInstallments()
        );

        Category category = categoryService.requireAccessibleCategoryForType(
                userId, request.categoryId(), TransactionType.EXPENSE);

        RecurringExpenseSchedule saved = expenseRepository.saveAndFlush(new RecurringExpenseSchedule(
                userId,
                request.kind(),
                request.name(),
                request.merchantOrLender(),
                request.amount(),
                category.getId(),
                frequency,
                request.expectedDayOfMonth(),
                billingMonth,
                request.paymentMethod() != null ? request.paymentMethod() : PaymentMethod.UPI,
                request.startDate(),
                request.endDate(),
                request.kind() == RecurringExpenseKind.EMI ? request.totalInstallments() : null
        ));

        LocalDate today = generationService.todayForUser(userId);
        if (!saved.getStartDate().isAfter(today)) {
            generationService.processExpenseSchedule(saved, today);
        }
        return toExpenseResponse(saved, category.getName(), today);
    }

    @Transactional(readOnly = true)
    public List<RecurringExpenseResponse> listExpenseSchedules(UUID userId, RecurringExpenseKind kind) {
        userService.findActiveUserById(userId);
        LocalDate today = generationService.todayForUser(userId);
        List<RecurringExpenseSchedule> schedules = (kind == null)
                ? expenseRepository.findByUserIdOrderByCreatedAtDesc(userId)
                : expenseRepository.findByUserIdAndKindOrderByCreatedAtDesc(userId, kind);

        Set<UUID> catIds = new HashSet<>();
        schedules.forEach(s -> catIds.add(s.getCategoryId()));
        Map<UUID, String> names = categoryService.getCategoryNamesByIds(userId, catIds);
        return schedules.stream()
                .map(s -> toExpenseResponse(s, names.getOrDefault(s.getCategoryId(), "Uncategorized"), today))
                .toList();
    }

    @Transactional(readOnly = true)
    public RecurringExpenseResponse getExpenseSchedule(UUID userId, UUID id) {
        userService.findActiveUserById(userId);
        RecurringExpenseSchedule schedule = requireExpenseSchedule(userId, id);
        Map<UUID, String> names = categoryService.getCategoryNamesByIds(userId, List.of(schedule.getCategoryId()));
        return toExpenseResponse(
                schedule,
                names.getOrDefault(schedule.getCategoryId(), "Uncategorized"),
                generationService.todayForUser(userId)
        );
    }

    @Transactional
    public RecurringExpenseResponse updateExpenseSchedule(UUID userId, UUID id, UpdateRecurringExpenseRequest request) {
        userService.findActiveUserById(userId);
        RecurringExpenseSchedule schedule = requireExpenseSchedule(userId, id);
        ensureNotCancelled(schedule.getStatus());

        if (request.name() != null) {
            requireNotBlank(request.name(), "Schedule name cannot be blank.");
            schedule.setName(request.name());
        }
        if (request.merchantOrLender() != null) {
            schedule.setMerchantOrLender(request.merchantOrLender());
        }
        if (request.amount() != null) {
            schedule.setAmount(request.amount());
        }
        if (request.categoryId() != null) {
            Category cat = categoryService.requireAccessibleCategoryForType(
                    userId, request.categoryId(), TransactionType.EXPENSE);
            schedule.setCategoryId(cat.getId());
        }
        if (request.frequency() != null) {
            schedule.setFrequency(request.frequency());
        }
        if (request.expectedDayOfMonth() != null) {
            schedule.setExpectedDayOfMonth(request.expectedDayOfMonth());
        }
        if (request.billingMonth() != null) {
            schedule.setBillingMonth(request.billingMonth());
        }
        if (request.paymentMethod() != null) {
            schedule.setPaymentMethod(request.paymentMethod());
        }
        if (request.startDate() != null) {
            schedule.setStartDate(request.startDate());
        }
        if (Boolean.TRUE.equals(request.clearEndDate())) {
            schedule.setEndDate(null);
        } else if (request.endDate() != null) {
            schedule.setEndDate(request.endDate());
        }
        if (Boolean.TRUE.equals(request.clearTotalInstallments())) {
            schedule.setTotalInstallments(null);
        } else if (request.totalInstallments() != null) {
            schedule.setTotalInstallments(request.totalInstallments());
        }

        validateDateRange(schedule.getStartDate(), schedule.getEndDate());
        Integer normalizedBillingMonth = validateExpenseScheduleRules(
                schedule.getKind(),
                schedule.getFrequency(),
                schedule.getBillingMonth(),
                schedule.getTotalInstallments()
        );
        schedule.setBillingMonth(normalizedBillingMonth);

        RecurringExpenseSchedule saved = expenseRepository.saveAndFlush(schedule);
        Map<UUID, String> names = categoryService.getCategoryNamesByIds(userId, List.of(saved.getCategoryId()));
        return toExpenseResponse(
                saved,
                names.getOrDefault(saved.getCategoryId(), "Uncategorized"),
                generationService.todayForUser(userId)
        );
    }

    @Transactional
    public RecurringExpenseResponse changeExpenseStatus(UUID userId, UUID id, RecurringScheduleStatus targetStatus) {
        userService.findActiveUserById(userId);
        RecurringExpenseSchedule schedule = requireExpenseSchedule(userId, id);
        validateStatusTransition(schedule.getStatus(), targetStatus);
        schedule.setStatus(targetStatus);
        RecurringExpenseSchedule saved = expenseRepository.saveAndFlush(schedule);
        Map<UUID, String> names = categoryService.getCategoryNamesByIds(userId, List.of(saved.getCategoryId()));
        return toExpenseResponse(
                saved,
                names.getOrDefault(saved.getCategoryId(), "Uncategorized"),
                generationService.todayForUser(userId)
        );
    }

    // ---- Upcoming Overview ----

    @Transactional(readOnly = true)
    public UpcomingRecurringResponse getUpcomingOverview(UUID userId, int daysAhead) {
        UserProfileResponse profile = userService.getCurrentUserProfile(userId);
        String timezone = profile.preferences().timezone();
        String currency = profile.preferences().preferredCurrency();
        int safeDays = Math.max(1, Math.min(daysAhead, 365));
        LocalDate today = LocalDate.now(ZoneId.of(timezone));
        LocalDate horizon = today.plusDays(safeDays);

        List<RecurringIncomeSchedule> activeIncome =
                incomeRepository.findByUserIdAndStatus(userId, RecurringScheduleStatus.ACTIVE);
        List<RecurringExpenseSchedule> activeExpenses =
                expenseRepository.findByUserIdAndStatus(userId, RecurringScheduleStatus.ACTIVE);

        Set<UUID> catIds = new HashSet<>();
        activeIncome.forEach(s -> catIds.add(s.getCategoryId()));
        activeExpenses.forEach(s -> catIds.add(s.getCategoryId()));
        Map<UUID, String> names = categoryService.getCategoryNamesByIds(userId, catIds);

        List<UpcomingItem> upcomingIncome = new ArrayList<>();
        BigDecimal totalIncome = ZERO_MONEY;
        for (RecurringIncomeSchedule s : activeIncome) {
            int count = occurrenceRepository.countBySourceTypeAndScheduleId(RecurringSourceType.INCOME, s.getId());
            LocalDate next = RecurringDateCalculator.computeNextOccurrenceDate(
                    RecurrenceFrequency.MONTHLY,
                    s.getExpectedDayOfMonth(),
                    null,
                    s.getStartDate(),
                    s.getEndDate(),
                    null,
                    count,
                    today
            );
            if (next != null && !next.isAfter(horizon)) {
                BigDecimal amt = s.getExpectedAmount().setScale(2, RoundingMode.HALF_UP);
                upcomingIncome.add(new UpcomingItem(
                        s.getId(),
                        RecurringSourceType.INCOME,
                        s.getName(),
                        null,
                        names.getOrDefault(s.getCategoryId(), "Uncategorized"),
                        s.getPaymentMethod(),
                        amt,
                        next
                ));
                totalIncome = totalIncome.add(amt);
            }
        }

        List<UpcomingItem> upcomingExpenses = new ArrayList<>();
        BigDecimal totalExpenses = ZERO_MONEY;
        for (RecurringExpenseSchedule s : activeExpenses) {
            RecurringSourceType sourceType = s.getKind().toSourceType();
            int count = occurrenceRepository.countBySourceTypeAndScheduleId(sourceType, s.getId());
            LocalDate next = RecurringDateCalculator.computeNextOccurrenceDate(
                    s.getFrequency(),
                    s.getExpectedDayOfMonth(),
                    s.getBillingMonth(),
                    s.getStartDate(),
                    s.getEndDate(),
                    s.getTotalInstallments(),
                    count,
                    today
            );
            if (next != null && !next.isAfter(horizon)) {
                BigDecimal amt = s.getAmount().setScale(2, RoundingMode.HALF_UP);
                upcomingExpenses.add(new UpcomingItem(
                        s.getId(),
                        sourceType,
                        s.getName(),
                        s.getMerchantOrLender(),
                        names.getOrDefault(s.getCategoryId(), "Uncategorized"),
                        s.getPaymentMethod(),
                        amt,
                        next
                ));
                totalExpenses = totalExpenses.add(amt);
            }
        }

        upcomingIncome.sort(Comparator.comparing(UpcomingItem::expectedDate));
        upcomingExpenses.sort(Comparator.comparing(UpcomingItem::expectedDate));

        return new UpcomingRecurringResponse(
                today,
                timezone,
                currency,
                upcomingIncome,
                upcomingExpenses,
                totalIncome,
                totalExpenses,
                UpcomingRecurringResponse.EXPECTED_DISCLAIMER
        );
    }

    // ---- Helpers ----

    private RecurringIncomeSchedule requireIncomeSchedule(UUID userId, UUID id) {
        return incomeRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "RECURRING_INCOME_NOT_FOUND",
                        "Recurring income schedule was not found."
                ));
    }

    private RecurringExpenseSchedule requireExpenseSchedule(UUID userId, UUID id) {
        return expenseRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "RECURRING_EXPENSE_NOT_FOUND",
                        "Recurring expense schedule was not found."
                ));
    }

    private RecurringIncomeResponse toIncomeResponse(
            RecurringIncomeSchedule schedule,
            String categoryName,
            LocalDate today
    ) {
        int count = occurrenceRepository.countBySourceTypeAndScheduleId(
                RecurringSourceType.INCOME, schedule.getId());
        LocalDate next = schedule.getStatus() == RecurringScheduleStatus.ACTIVE
                ? RecurringDateCalculator.computeNextOccurrenceDate(
                        RecurrenceFrequency.MONTHLY,
                        schedule.getExpectedDayOfMonth(),
                        null,
                        schedule.getStartDate(),
                        schedule.getEndDate(),
                        null,
                        count,
                        today
                )
                : null;
        return RecurringIncomeResponse.from(schedule, categoryName, count, next);
    }

    private RecurringExpenseResponse toExpenseResponse(
            RecurringExpenseSchedule schedule,
            String categoryName,
            LocalDate today
    ) {
        RecurringSourceType sourceType = schedule.getKind().toSourceType();
        int count = occurrenceRepository.countBySourceTypeAndScheduleId(sourceType, schedule.getId());
        LocalDate next = schedule.getStatus() == RecurringScheduleStatus.ACTIVE
                ? RecurringDateCalculator.computeNextOccurrenceDate(
                        schedule.getFrequency(),
                        schedule.getExpectedDayOfMonth(),
                        schedule.getBillingMonth(),
                        schedule.getStartDate(),
                        schedule.getEndDate(),
                        schedule.getTotalInstallments(),
                        count,
                        today
                )
                : null;
        return RecurringExpenseResponse.from(schedule, categoryName, count, next);
    }

    private Integer validateExpenseScheduleRules(
            RecurringExpenseKind kind,
            RecurrenceFrequency frequency,
            Integer billingMonth,
            Integer totalInstallments
    ) {
        if (kind == RecurringExpenseKind.EMI && frequency != RecurrenceFrequency.MONTHLY) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_EMI_FREQUENCY",
                    "EMI schedules currently support MONTHLY frequency only."
            );
        }
        if (kind == RecurringExpenseKind.SUBSCRIPTION && totalInstallments != null) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_SUBSCRIPTION_INSTALLMENTS",
                    "Subscriptions do not support fixed installment counts. Use an end date instead."
            );
        }
        if (frequency == RecurrenceFrequency.YEARLY) {
            if (billingMonth == null || billingMonth < 1 || billingMonth > 12) {
                throw new ApiException(
                        HttpStatus.BAD_REQUEST,
                        "BILLING_MONTH_REQUIRED",
                        "Billing month (1–12) is required for yearly subscriptions."
                );
            }
            return billingMonth;
        }
        return null;
    }

    private void validateDateRange(LocalDate startDate, LocalDate endDate) {
        if (endDate != null && endDate.isBefore(startDate)) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_DATE_RANGE",
                    "End date cannot be before start date."
            );
        }
    }

    private void ensureNotCancelled(RecurringScheduleStatus status) {
        if (status == RecurringScheduleStatus.CANCELLED) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "SCHEDULE_CANCELLED",
                    "Cancelled schedules cannot be modified."
            );
        }
    }

    private void validateStatusTransition(RecurringScheduleStatus current, RecurringScheduleStatus target) {
        if (current == RecurringScheduleStatus.CANCELLED && target != RecurringScheduleStatus.CANCELLED) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "SCHEDULE_CANCELLED",
                    "Cancelled schedules cannot be resumed or paused."
            );
        }
    }

    private void requireNotBlank(String value, String message) {
        if (value.trim().isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", message);
        }
    }
}
