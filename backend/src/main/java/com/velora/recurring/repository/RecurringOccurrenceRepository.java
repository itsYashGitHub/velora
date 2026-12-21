package com.velora.recurring.repository;

import com.velora.recurring.entity.RecurringOccurrence;
import com.velora.recurring.entity.RecurringSourceType;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RecurringOccurrenceRepository extends JpaRepository<RecurringOccurrence, UUID> {

    boolean existsBySourceTypeAndScheduleIdAndOccurrenceDate(
            RecurringSourceType sourceType,
            UUID scheduleId,
            LocalDate occurrenceDate
    );

    int countBySourceTypeAndScheduleId(RecurringSourceType sourceType, UUID scheduleId);
}
