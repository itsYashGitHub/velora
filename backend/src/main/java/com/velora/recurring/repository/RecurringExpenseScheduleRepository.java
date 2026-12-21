package com.velora.recurring.repository;

import com.velora.recurring.entity.RecurringExpenseKind;
import com.velora.recurring.entity.RecurringExpenseSchedule;
import com.velora.recurring.entity.RecurringScheduleStatus;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RecurringExpenseScheduleRepository extends JpaRepository<RecurringExpenseSchedule, UUID> {

    List<RecurringExpenseSchedule> findByUserIdOrderByCreatedAtDesc(UUID userId);

    List<RecurringExpenseSchedule> findByUserIdAndKindOrderByCreatedAtDesc(UUID userId, RecurringExpenseKind kind);

    List<RecurringExpenseSchedule> findByUserIdAndStatus(UUID userId, RecurringScheduleStatus status);

    List<RecurringExpenseSchedule> findByStatus(RecurringScheduleStatus status);

    Optional<RecurringExpenseSchedule> findByIdAndUserId(UUID id, UUID userId);
}
