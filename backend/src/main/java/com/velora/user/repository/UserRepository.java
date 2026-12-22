package com.velora.user.repository;

import com.velora.user.entity.AccountStatus;
import com.velora.user.entity.User;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, UUID> {
    Optional<User> findByEmail(String email);

    boolean existsByEmail(String email);

    @Query("SELECT u.id FROM User u WHERE u.accountStatus = :status")
    List<UUID> findIdsByAccountStatus(@Param("status") AccountStatus status);
}
