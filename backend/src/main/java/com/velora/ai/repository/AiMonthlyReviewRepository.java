package com.velora.ai.repository;

import com.velora.ai.entity.AiMonthlyReview;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AiMonthlyReviewRepository extends JpaRepository<AiMonthlyReview, UUID> {

    Optional<AiMonthlyReview> findByUserIdAndYearMonth(UUID userId, String yearMonth);
}
