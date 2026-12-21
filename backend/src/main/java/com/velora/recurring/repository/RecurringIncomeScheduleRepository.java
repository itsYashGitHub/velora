package com.velora.recurring.repository;

import com.velora.recurring.entity.RecurringIncomeSchedule;
import com.velora.recurring.entity.RecurringScheduleStatus;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RecurringIncomeScheduleRepository extends JpaRepository<RecurringIncomeSchedule, UUID> {

    List<RecurringIncomeSchedule> findByUserIdOrderByCreatedAtDesc(UUID userId);

    List<RecurringIncomeSchedule> findByUserIdAndStatus(UUID userId, RecurringScheduleStatus status);

    List<RecurringIncomeSchedule> findByStatus(RecurringScheduleStatus status);

    Optional<RecurringIncomeSchedule> findByIdAndUserId(UUID id, UUID userId);
}
