package com.velora.category.repository;

import com.velora.category.entity.Category;
import com.velora.category.entity.TransactionType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CategoryRepository extends JpaRepository<Category, UUID> {

    @Query("""
            SELECT c FROM Category c
            WHERE (c.userId IS NULL OR c.userId = :userId)
            ORDER BY c.type ASC, c.system DESC, LOWER(c.name) ASC
            """)
    List<Category> findAvailableByUserId(@Param("userId") UUID userId);

    @Query("""
            SELECT c FROM Category c
            WHERE (c.userId IS NULL OR c.userId = :userId)
              AND c.type = :type
            ORDER BY c.system DESC, LOWER(c.name) ASC
            """)
    List<Category> findAvailableByUserIdAndType(
            @Param("userId") UUID userId,
            @Param("type") TransactionType type
    );

    @Query("""
            SELECT c FROM Category c
            WHERE c.id = :id
              AND (c.userId IS NULL OR c.userId = :userId)
            """)
    Optional<Category> findAccessibleByIdAndUserId(
            @Param("id") UUID id,
            @Param("userId") UUID userId
    );

    @Query("""
            SELECT c FROM Category c
            WHERE c.id IN :ids
              AND (c.userId IS NULL OR c.userId = :userId)
            """)
    List<Category> findAllAccessibleByIdsAndUserId(
            @Param("ids") Collection<UUID> ids,
            @Param("userId") UUID userId
    );

    @Query("""
            SELECT COUNT(c) > 0 FROM Category c
            WHERE c.type = :type
              AND LOWER(c.name) = LOWER(:name)
              AND (c.userId IS NULL OR c.userId = :userId)
            """)
    boolean existsAccessibleDuplicate(
            @Param("userId") UUID userId,
            @Param("type") TransactionType type,
            @Param("name") String name
    );

    @Query("""
            SELECT COUNT(c) > 0 FROM Category c
            WHERE c.type = :type
              AND LOWER(c.name) = LOWER(:name)
              AND c.id <> :excludeId
              AND (c.userId IS NULL OR c.userId = :userId)
            """)
    boolean existsAccessibleDuplicateExcluding(
            @Param("userId") UUID userId,
            @Param("type") TransactionType type,
            @Param("name") String name,
            @Param("excludeId") UUID excludeId
    );
}
