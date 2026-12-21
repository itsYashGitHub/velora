package com.velora.transaction.repository;

import com.velora.transaction.entity.FinancialProfile;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FinancialProfileRepository extends JpaRepository<FinancialProfile, UUID> {

    Optional<FinancialProfile> findByUserId(UUID userId);

    boolean existsByUserId(UUID userId);
}
