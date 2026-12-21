package com.velora.recurring.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.velora.recurring.entity.RecurrenceFrequency;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import org.junit.jupiter.api.Test;

class RecurringDateCalculatorTest {

    @Test
    void clampsDay31AcrossFebruaryNonLeapAndLeapAnd30DayMonths() {
        assertThat(RecurringDateCalculator.resolveMonthlyDate(YearMonth.of(2025, 2), 31))
                .isEqualTo(LocalDate.of(2025, 2, 28));
        assertThat(RecurringDateCalculator.resolveMonthlyDate(YearMonth.of(2024, 2), 31))
                .isEqualTo(LocalDate.of(2024, 2, 29));
        assertThat(RecurringDateCalculator.resolveMonthlyDate(YearMonth.of(2026, 4), 31))
                .isEqualTo(LocalDate.of(2026, 4, 30));
        assertThat(RecurringDateCalculator.resolveMonthlyDate(YearMonth.of(2026, 12), 31))
                .isEqualTo(LocalDate.of(2026, 12, 31));
    }

    @Test
    void handlesYearlySubscriptionsIncludingLeapDay() {
        List<LocalDate> dates = RecurringDateCalculator.listScheduledOccurrencesUpTo(
                RecurrenceFrequency.YEARLY,
                29,
                2,
                LocalDate.of(2024, 1, 1),
                null,
                null,
                LocalDate.of(2026, 12, 31)
        );
        assertThat(dates).containsExactly(
                LocalDate.of(2024, 2, 29),
                LocalDate.of(2025, 2, 28),
                LocalDate.of(2026, 2, 28)
        );
    }

    @Test
    void catchesUpMissedOccurrencesStrictlyWithinStartAndEndDates() {
        List<LocalDate> dates = RecurringDateCalculator.listScheduledOccurrencesUpTo(
                RecurrenceFrequency.MONTHLY,
                5,
                null,
                LocalDate.of(2026, 1, 10), // Jan 5 is before startDate -> excluded!
                LocalDate.of(2026, 4, 4),  // Apr 5 is after endDate -> excluded!
                null,
                LocalDate.of(2026, 12, 31)
        );
        assertThat(dates).containsExactly(
                LocalDate.of(2026, 2, 5),
                LocalDate.of(2026, 3, 5)
        );
    }

    @Test
    void respectsFixedEmiInstallmentLimit() {
        List<LocalDate> dates = RecurringDateCalculator.listScheduledOccurrencesUpTo(
                RecurrenceFrequency.MONTHLY,
                1,
                null,
                LocalDate.of(2026, 1, 1),
                null,
                3,
                LocalDate.of(2026, 12, 31)
        );
        assertThat(dates).containsExactly(
                LocalDate.of(2026, 1, 1),
                LocalDate.of(2026, 2, 1),
                LocalDate.of(2026, 3, 1)
        );

        LocalDate nextAfterAll = RecurringDateCalculator.computeNextOccurrenceDate(
                RecurrenceFrequency.MONTHLY,
                1,
                null,
                LocalDate.of(2026, 1, 1),
                null,
                3,
                3,
                LocalDate.of(2026, 4, 1)
        );
        assertThat(nextAfterAll).isNull();
    }
}
