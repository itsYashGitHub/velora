package com.velora.common.health;

import com.velora.common.health.HealthResponse.DatabaseHealth;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Service;

@Service
public class HealthService {

    private static final Logger log = LoggerFactory.getLogger(HealthService.class);

    private final DataSource dataSource;
    private final String applicationName;
    private final String appVersion;
    private final Environment environment;

    public HealthService(
            DataSource dataSource,
            @Value("${spring.application.name:velora-backend}") String applicationName,
            @Value("${velora.app.version:0.1.0}") String appVersion,
            Environment environment
    ) {
        this.dataSource = dataSource;
        this.applicationName = applicationName;
        this.appVersion = appVersion;
        this.environment = environment;
    }

    public HealthResponse checkHealth() {
        DatabaseHealth databaseHealth = checkDatabase();
        String overallStatus = "UP".equals(databaseHealth.status()) ? "UP" : "DEGRADED";
        String[] activeProfiles = environment.getActiveProfiles();
        String activeEnv = activeProfiles.length > 0 ? String.join(",", activeProfiles) : "default";

        return new HealthResponse(
                applicationName,
                overallStatus,
                databaseHealth,
                appVersion,
                activeEnv,
                Instant.now()
        );
    }

    private DatabaseHealth checkDatabase() {
        try (Connection connection = dataSource.getConnection();
             PreparedStatement statement = connection.prepareStatement("SELECT 1");
             ResultSet resultSet = statement.executeQuery()) {
            if (resultSet.next() && resultSet.getInt(1) == 1) {
                var metaData = connection.getMetaData();
                String engine = metaData.getDatabaseProductName() + " " + metaData.getDatabaseProductVersion();
                return new DatabaseHealth("UP", engine);
            }
            return new DatabaseHealth("DOWN", "PostgreSQL");
        } catch (SQLException ex) {
            log.warn("Database health check failed: {}", ex.getMessage());
            return new DatabaseHealth("DOWN", "PostgreSQL");
        }
    }
}
