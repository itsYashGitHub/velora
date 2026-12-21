package com.velora.recurring.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(
        name = "velora.recurring.scheduler-enabled",
        havingValue = "true",
        matchIfMissing = true
)
public class RecurringScheduler {

    private static final Logger log = LoggerFactory.getLogger(RecurringScheduler.class);

    private final RecurringGenerationService generationService;

    public RecurringScheduler(RecurringGenerationService generationService) {
        this.generationService = generationService;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void processMissedOnStartup() {
        try {
            generationService.processAllActiveSchedules();
        } catch (Exception ex) {
            log.error("Recurring startup catch-up failed.", ex);
        }
    }

    @Scheduled(cron = "${velora.recurring.cron:0 5 * * * *}")
    public void processScheduled() {
        try {
            generationService.processAllActiveSchedules();
        } catch (Exception ex) {
            log.error("Scheduled recurring transaction generation failed.", ex);
        }
    }
}
