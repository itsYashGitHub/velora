package com.velora.ai.service;

import com.velora.ai.config.AiProperties;
import com.velora.common.exception.ApiException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Per-user sliding-window in-memory rate limiter for expensive LLM endpoints.
 */
@Component
public class AiRateLimiter {

    private static final Duration ONE_MINUTE = Duration.ofMinutes(1);
    private static final Duration ONE_DAY = Duration.ofDays(1);

    private final AiProperties properties;
    private final ConcurrentHashMap<UUID, Deque<Instant>> requestLog = new ConcurrentHashMap<>();

    public AiRateLimiter(AiProperties properties) {
        this.properties = properties;
    }

    public void checkAndConsume(UUID userId) {
        if (!tryConsume(userId, Instant.now())) {
            throw new ApiException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "AI_RATE_LIMITED",
                    "You have reached the Velora AI request limit. Please wait a moment and try again."
            );
        }
    }

    public boolean tryConsume(UUID userId) {
        return tryConsume(userId, Instant.now());
    }

    public boolean tryConsume(UUID userId, Instant now) {
        int perMinute = Math.max(1, properties.getRateLimitPerMinute());
        int perDay = Math.max(perMinute, properties.getRateLimitPerDay());

        Deque<Instant> timestamps = requestLog.computeIfAbsent(userId, ignored -> new ArrayDeque<>());
        synchronized (timestamps) {
            Instant dayCutoff = now.minus(ONE_DAY);
            while (!timestamps.isEmpty() && timestamps.peekFirst().isBefore(dayCutoff)) {
                timestamps.pollFirst();
            }

            if (timestamps.size() >= perDay) {
                return false;
            }

            Instant minuteCutoff = now.minus(ONE_MINUTE);
            int recentCount = 0;
            for (Instant ts : timestamps) {
                if (!ts.isBefore(minuteCutoff)) {
                    recentCount++;
                }
            }
            if (recentCount >= perMinute) {
                return false;
            }

            timestamps.addLast(now);
            return true;
        }
    }
}
