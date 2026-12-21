package com.velora.recurring.service;

import com.velora.recurring.entity.RecurrenceFrequency;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;

/**
 * Pure date calculator for recurring schedules (no database dependencies).
 * Handles 28/29/30/31-day months, leap years, yearly schedules, start/end boundaries,
 * and fixed-installment EMIs safely.
 */
public final class RecurringDateCalculator {

    private RecurringDateCalculator() {
    }

    public static LocalDate resolveMonthlyDate(YearMonth yearMonth, int expectedDayOfMonth) {
        int clampedDay = Math.min(expectedDayOfMonth, yearMonth.lengthOfMonth());
        return yearMonth.atDay(clampedDay);
    }

    public static LocalDate resolveYearlyDate(int year, int billingMonth, int expectedDayOfMonth) {
        YearMonth ym = YearMonth.of(year, billingMonth);
        return resolveMonthlyDate(ym, expectedDayOfMonth);
    }

    /**
     * Returns all scheduled occurrence dates strictly within [startDate, min(asOfDate, endDate)].
     * When {@code totalInstallments} is set (e.g. fixed-term EMIs), stops after that many total
     * occurrences from {@code startDate} onward.
     */
    public static List<LocalDate> listScheduledOccurrencesUpTo(
            RecurrenceFrequency frequency,
            int expectedDayOfMonth,
            Integer billingMonth,
            LocalDate startDate,
            LocalDate endDate,
            Integer totalInstallments,
            LocalDate asOfDate
    ) {
        LocalDate effectiveEnd = endDate != null && endDate.isBefore(asOfDate) ? endDate : asOfDate;
        if (effectiveEnd.isBefore(startDate)) {
            return List.of();
        }

        List<LocalDate> dates = new ArrayList<>();
        if (frequency == RecurrenceFrequency.MONTHLY) {
            YearMonth current = YearMonth.from(startDate);
            YearMonth endMonth = YearMonth.from(effectiveEnd);
            while (!current.isAfter(endMonth)) {
                LocalDate candidate = resolveMonthlyDate(current, expectedDayOfMonth);
                if (!candidate.isBefore(startDate) && !candidate.isAfter(effectiveEnd)) {
                    dates.add(candidate);
                    if (totalInstallments != null && dates.size() >= totalInstallments) {
                        break;
                    }
                }
                current = current.plusMonths(1);
            }
        } else if (frequency == RecurrenceFrequency.YEARLY) {
            if (billingMonth == null) {
                throw new IllegalArgumentException("billingMonth is required for YEARLY schedules.");
            }
            int currentYear = startDate.getYear();
            int endYear = effectiveEnd.getYear();
            while (currentYear <= endYear) {
                LocalDate candidate = resolveYearlyDate(currentYear, billingMonth, expectedDayOfMonth);
                if (!candidate.isBefore(startDate) && !candidate.isAfter(effectiveEnd)) {
                    dates.add(candidate);
                    if (totalInstallments != null && dates.size() >= totalInstallments) {
                        break;
                    }
                }
                currentYear++;
            }
        }

        return dates;
    }

    /**
     * Returns the next scheduled occurrence date on or after {@code fromDate} (respecting startDate,
     * endDate, and remaining installments), or null if the schedule has no future occurrences.
     */
    public static LocalDate computeNextOccurrenceDate(
            RecurrenceFrequency frequency,
            int expectedDayOfMonth,
            Integer billingMonth,
            LocalDate startDate,
            LocalDate endDate,
            Integer totalInstallments,
            int alreadyGeneratedCount,
            LocalDate fromDate
    ) {
        if (totalInstallments != null && alreadyGeneratedCount >= totalInstallments) {
            return null;
        }
        LocalDate earliest = startDate.isAfter(fromDate) ? startDate : fromDate;
        if (endDate != null && earliest.isAfter(endDate)) {
            return null;
        }

        if (frequency == RecurrenceFrequency.MONTHLY) {
            YearMonth ym = YearMonth.from(earliest);
            for (int i = 0; i < 24; i++) {
                LocalDate candidate = resolveMonthlyDate(ym, expectedDayOfMonth);
                if (!candidate.isBefore(earliest)) {
                    if (endDate != null && candidate.isAfter(endDate)) {
                        return null;
                    }
                    return candidate;
                }
                ym = ym.plusMonths(1);
            }
            return null;
        }

        if (billingMonth == null) {
            return null;
        }
        int year = earliest.getYear();
        for (int i = 0; i < 5; i++) {
            LocalDate candidate = resolveYearlyDate(year, billingMonth, expectedDayOfMonth);
            if (!candidate.isBefore(earliest)) {
                if (endDate != null && candidate.isAfter(endDate)) {
                    return null;
                }
                return candidate;
            }
            year++;
        }
        return null;
    }
}
