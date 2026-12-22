package com.velora.recurring.service;

import com.velora.category.entity.TransactionType;
import com.velora.recurring.entity.RecurrenceFrequency;
import com.velora.recurring.entity.RecurringExpenseSchedule;
import com.velora.recurring.entity.RecurringIncomeSchedule;
import com.velora.recurring.entity.RecurringScheduleStatus;
import com.velora.recurring.entity.RecurringSourceType;
import com.velora.recurring.repository.RecurringExpenseScheduleRepository;
import com.velora.recurring.repository.RecurringIncomeScheduleRepository;
import com.velora.recurring.repository.RecurringOccurrenceRepository;
import com.velora.user.service.UserService;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class RecurringGenerationService {

    private static final Logger log = LoggerFactory.getLogger(RecurringGenerationService.class);

    private final RecurringIncomeScheduleRepository incomeRepository;
    private final RecurringExpenseScheduleRepository expenseRepository;
    private final RecurringOccurrenceRepository occurrenceRepository;
    private final RecurringOccurrenceWriter occurrenceWriter;
    private final UserService userService;

    public RecurringGenerationService(
            RecurringIncomeScheduleRepository incomeRepository,
            RecurringExpenseScheduleRepository expenseRepository,
            RecurringOccurrenceRepository occurrenceRepository,
            RecurringOccurrenceWriter occurrenceWriter,
            UserService userService
    ) {
        this.incomeRepository = incomeRepository;
        this.expenseRepository = expenseRepository;
        this.occurrenceRepository = occurrenceRepository;
        this.occurrenceWriter = occurrenceWriter;
        this.userService = userService;
    }

    public int processAllActiveSchedules() {
        int generated = 0;

        for (RecurringIncomeSchedule schedule : incomeRepository.findByStatus(RecurringScheduleStatus.ACTIVE)) {
            if (userService.isDemoUserId(schedule.getUserId())) {
                continue;
            }
            LocalDate today = todayForUser(schedule.getUserId());
            generated += processIncomeSchedule(schedule, today);
        }

        for (RecurringExpenseSchedule schedule : expenseRepository.findByStatus(RecurringScheduleStatus.ACTIVE)) {
            if (userService.isDemoUserId(schedule.getUserId())) {
                continue;
            }
            LocalDate today = todayForUser(schedule.getUserId());
            generated += processExpenseSchedule(schedule, today);
        }

        if (generated > 0) {
            log.info("Generated {} due recurring transaction(s).", generated);
        }
        return generated;
    }

    public int processDueForUser(UUID userId) {
        LocalDate today = todayForUser(userId);
        int generated = 0;

        for (RecurringIncomeSchedule schedule :
                incomeRepository.findByUserIdAndStatus(userId, RecurringScheduleStatus.ACTIVE)) {
            generated += processIncomeSchedule(schedule, today);
        }

        for (RecurringExpenseSchedule schedule :
                expenseRepository.findByUserIdAndStatus(userId, RecurringScheduleStatus.ACTIVE)) {
            generated += processExpenseSchedule(schedule, today);
        }

        return generated;
    }

    public int processIncomeSchedule(RecurringIncomeSchedule schedule, LocalDate asOfDate) {
        if (schedule.getStatus() != RecurringScheduleStatus.ACTIVE) {
            return 0;
        }
        List<LocalDate> dueDates = RecurringDateCalculator.listScheduledOccurrencesUpTo(
                RecurrenceFrequency.MONTHLY,
                schedule.getExpectedDayOfMonth(),
                null,
                schedule.getStartDate(),
                schedule.getEndDate(),
                null,
                asOfDate
        );

        int createdCount = 0;
        for (LocalDate dueDate : dueDates) {
            boolean created = occurrenceWriter.createOccurrenceAndTransaction(
                    schedule.getUserId(),
                    RecurringSourceType.INCOME,
                    schedule.getId(),
                    dueDate,
                    TransactionType.INCOME,
                    schedule.getExpectedAmount(),
                    schedule.getName(),
                    schedule.getCategoryId(),
                    schedule.getPaymentMethod(),
                    schedule.getName(),
                    "Auto-recorded from recurring income schedule (expected credit)."
            );
            if (created) {
                createdCount++;
            }
        }
        return createdCount;
    }

    public int processExpenseSchedule(RecurringExpenseSchedule schedule, LocalDate asOfDate) {
        if (schedule.getStatus() != RecurringScheduleStatus.ACTIVE) {
            return 0;
        }
        RecurringSourceType sourceType = schedule.getKind().toSourceType();
        List<LocalDate> dueDates = RecurringDateCalculator.listScheduledOccurrencesUpTo(
                schedule.getFrequency(),
                schedule.getExpectedDayOfMonth(),
                schedule.getBillingMonth(),
                schedule.getStartDate(),
                schedule.getEndDate(),
                schedule.getTotalInstallments(),
                asOfDate
        );

        int existingCount = occurrenceRepository.countBySourceTypeAndScheduleId(sourceType, schedule.getId());
        int createdCount = 0;
        String label = schedule.getKind().name().equals("EMI") ? "EMI" : "subscription";

        for (LocalDate dueDate : dueDates) {
            if (schedule.getTotalInstallments() != null
                    && existingCount >= schedule.getTotalInstallments()) {
                break;
            }
            boolean created = occurrenceWriter.createOccurrenceAndTransaction(
                    schedule.getUserId(),
                    sourceType,
                    schedule.getId(),
                    dueDate,
                    TransactionType.EXPENSE,
                    schedule.getAmount(),
                    schedule.getName(),
                    schedule.getCategoryId(),
                    schedule.getPaymentMethod(),
                    schedule.getMerchantOrLender() != null
                            ? schedule.getMerchantOrLender()
                            : schedule.getName(),
                    "Auto-recorded from recurring " + label + " schedule (expected debit)."
            );
            if (created) {
                createdCount++;
                existingCount++;
            }
        }
        return createdCount;
    }

    public LocalDate todayForUser(UUID userId) {
        String timezone = userService.getUserTimezone(userId);
        return LocalDate.now(ZoneId.of(timezone));
    }
}
