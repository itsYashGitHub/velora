package com.velora.recurring.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.velora.category.entity.TransactionType;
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
import com.velora.user.service.UserService;
import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class RecurringGenerationServiceTest {

    @Mock
    private RecurringIncomeScheduleRepository incomeRepository;

    @Mock
    private RecurringExpenseScheduleRepository expenseRepository;

    @Mock
    private RecurringOccurrenceRepository occurrenceRepository;

    @Mock
    private RecurringOccurrenceWriter occurrenceWriter;

    @Mock
    private UserService userService;

    @InjectMocks
    private RecurringGenerationService generationService;

    @Test
    void generatesIncomeOnceAndPreventsDuplicatesOnSubsequentRuns() {
        UUID userId = UUID.randomUUID();
        UUID catId = UUID.randomUUID();
        RecurringIncomeSchedule schedule = new RecurringIncomeSchedule(
                userId,
                "Monthly Salary",
                new BigDecimal("40000.00"),
                catId,
                1,
                PaymentMethod.BANK_TRANSFER,
                LocalDate.of(2026, 10, 1),
                null
        );
        setId(schedule, UUID.randomUUID());

        Set<LocalDate> generated = new HashSet<>();
        when(occurrenceWriter.createOccurrenceAndTransaction(
                eq(userId),
                eq(RecurringSourceType.INCOME),
                eq(schedule.getId()),
                any(LocalDate.class),
                eq(TransactionType.INCOME),
                eq(new BigDecimal("40000.00")),
                eq("Monthly Salary"),
                eq(catId),
                eq(PaymentMethod.BANK_TRANSFER),
                eq("Monthly Salary"),
                any(String.class)
        )).thenAnswer(inv -> generated.add(inv.getArgument(3)));

        int firstRun = generationService.processIncomeSchedule(schedule, LocalDate.of(2026, 12, 15));
        int secondRun = generationService.processIncomeSchedule(schedule, LocalDate.of(2026, 12, 15));

        assertThat(firstRun).isEqualTo(3); // Oct 1, Nov 1, Dec 1
        assertThat(secondRun).isEqualTo(0); // Idempotent!
    }

    @Test
    void pausedAndCancelledSchedulesNeverGenerateTransactions() {
        UUID userId = UUID.randomUUID();
        RecurringIncomeSchedule paused = new RecurringIncomeSchedule(
                userId, "Bonus", new BigDecimal("5000.00"), UUID.randomUUID(),
                1, PaymentMethod.BANK_TRANSFER, LocalDate.of(2026, 1, 1), null);
        paused.setStatus(RecurringScheduleStatus.PAUSED);

        RecurringExpenseSchedule cancelled = new RecurringExpenseSchedule(
                userId, RecurringExpenseKind.SUBSCRIPTION, "Music", "Spotify",
                new BigDecimal("199.00"), UUID.randomUUID(), RecurrenceFrequency.MONTHLY,
                5, null, PaymentMethod.UPI, LocalDate.of(2026, 1, 1), null, null);
        cancelled.setStatus(RecurringScheduleStatus.CANCELLED);

        assertThat(generationService.processIncomeSchedule(paused, LocalDate.of(2026, 12, 20))).isZero();
        assertThat(generationService.processExpenseSchedule(cancelled, LocalDate.of(2026, 12, 20))).isZero();
        verifyNoInteractions(occurrenceWriter);
    }

    @Test
    void emiStopsAfterTotalInstallmentsEvenIfPriorOccurrenceTransactionWasDeleted() {
        UUID userId = UUID.randomUUID();
        UUID catId = UUID.randomUUID();
        RecurringExpenseSchedule emi = new RecurringExpenseSchedule(
                userId, RecurringExpenseKind.EMI, "Education Loan", "Bank",
                new BigDecimal("10000.00"), catId, RecurrenceFrequency.MONTHLY,
                1, null, PaymentMethod.BANK_TRANSFER, LocalDate.of(2026, 1, 1), null, 2);
        setId(emi, UUID.randomUUID());

        // Pretend 2 occurrences already exist in recurring_occurrences (even if user deleted 1 tx)
        when(occurrenceRepository.countBySourceTypeAndScheduleId(RecurringSourceType.EMI, emi.getId()))
                .thenReturn(2);

        int generated = generationService.processExpenseSchedule(emi, LocalDate.of(2026, 12, 1));
        assertThat(generated).isZero();
        verifyNoInteractions(occurrenceWriter);
    }

    private void setId(Object entity, UUID id) {
        try {
            Field f = entity.getClass().getDeclaredField("id");
            f.setAccessible(true);
            f.set(entity, id);
        } catch (ReflectiveOperationException ex) {
            throw new RuntimeException(ex);
        }
    }
}
