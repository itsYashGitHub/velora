package com.velora.insights.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(
        name = "velora.insights.scheduler-enabled",
        havingValue = "true",
        matchIfMissing = true
)
public class InsightsEvaluationScheduler {

    private static final Logger log = LoggerFactory.getLogger(InsightsEvaluationScheduler.class);

    private final BudgetAlertService budgetAlertService;

    public InsightsEvaluationScheduler(BudgetAlertService budgetAlertService) {
        this.budgetAlertService = budgetAlertService;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void evaluateOnStartup() {
        try {
            int created = budgetAlertService.evaluateAllActiveUsers();
            if (created > 0) {
                log.info("Generated {} proactive notification(s) on startup.", created);
            }
        } catch (Exception ex) {
            log.error("Startup notification evaluation failed.", ex);
        }
    }

    @Scheduled(cron = "${velora.insights.cron:0 15 * * * *}")
    public void evaluateScheduled() {
        try {
            int created = budgetAlertService.evaluateAllActiveUsers();
            if (created > 0) {
                log.info("Generated {} proactive notification(s) during scheduled run.", created);
            }
        } catch (Exception ex) {
            log.error("Scheduled notification evaluation failed.", ex);
        }
    }
}
