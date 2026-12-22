package com.velora.insights.config;

import java.math.BigDecimal;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "velora.insights")
public class InsightsProperties {

    private BigDecimal budgetWarningPercent = new BigDecimal("80.00");
    private BigDecimal budgetExceededPercent = new BigDecimal("100.00");
    private int projectionMinDaysElapsed = 5;
    private int projectionMinBaselineMonths = 1;
    private int projectionMinBaselineTransactions = 3;
    private int projectionMaxHistoryMonths = 3;
    private int unusualMinBaselineMonths = 2;
    private int unusualMinHistoricalTransactions = 3;
    private BigDecimal unusualSpikeMultiplier = new BigDecimal("2.50");
    private BigDecimal unusualMinAmount = new BigDecimal("500.00");
    private int unusualLookbackDays = 7;
    private int upcomingReminderDaysAhead = 3;
    private BigDecimal categoryChangeMinPercent = new BigDecimal("10.00");
    private BigDecimal categoryChangeMinAmount = new BigDecimal("200.00");
    private boolean schedulerEnabled = true;

    public BigDecimal getBudgetWarningPercent() {
        return budgetWarningPercent;
    }

    public void setBudgetWarningPercent(BigDecimal budgetWarningPercent) {
        this.budgetWarningPercent = budgetWarningPercent;
    }

    public BigDecimal getBudgetExceededPercent() {
        return budgetExceededPercent;
    }

    public void setBudgetExceededPercent(BigDecimal budgetExceededPercent) {
        this.budgetExceededPercent = budgetExceededPercent;
    }

    public int getProjectionMinDaysElapsed() {
        return projectionMinDaysElapsed;
    }

    public void setProjectionMinDaysElapsed(int projectionMinDaysElapsed) {
        this.projectionMinDaysElapsed = projectionMinDaysElapsed;
    }

    public int getProjectionMinBaselineMonths() {
        return projectionMinBaselineMonths;
    }

    public void setProjectionMinBaselineMonths(int projectionMinBaselineMonths) {
        this.projectionMinBaselineMonths = projectionMinBaselineMonths;
    }

    public int getProjectionMinBaselineTransactions() {
        return projectionMinBaselineTransactions;
    }

    public void setProjectionMinBaselineTransactions(int projectionMinBaselineTransactions) {
        this.projectionMinBaselineTransactions = projectionMinBaselineTransactions;
    }

    public int getProjectionMaxHistoryMonths() {
        return projectionMaxHistoryMonths;
    }

    public void setProjectionMaxHistoryMonths(int projectionMaxHistoryMonths) {
        this.projectionMaxHistoryMonths = projectionMaxHistoryMonths;
    }

    public int getUnusualMinBaselineMonths() {
        return unusualMinBaselineMonths;
    }

    public void setUnusualMinBaselineMonths(int unusualMinBaselineMonths) {
        this.unusualMinBaselineMonths = unusualMinBaselineMonths;
    }

    public int getUnusualMinHistoricalTransactions() {
        return unusualMinHistoricalTransactions;
    }

    public void setUnusualMinHistoricalTransactions(int unusualMinHistoricalTransactions) {
        this.unusualMinHistoricalTransactions = unusualMinHistoricalTransactions;
    }

    public BigDecimal getUnusualSpikeMultiplier() {
        return unusualSpikeMultiplier;
    }

    public void setUnusualSpikeMultiplier(BigDecimal unusualSpikeMultiplier) {
        this.unusualSpikeMultiplier = unusualSpikeMultiplier;
    }

    public BigDecimal getUnusualMinAmount() {
        return unusualMinAmount;
    }

    public void setUnusualMinAmount(BigDecimal unusualMinAmount) {
        this.unusualMinAmount = unusualMinAmount;
    }

    public int getUnusualLookbackDays() {
        return unusualLookbackDays;
    }

    public void setUnusualLookbackDays(int unusualLookbackDays) {
        this.unusualLookbackDays = unusualLookbackDays;
    }

    public int getUpcomingReminderDaysAhead() {
        return upcomingReminderDaysAhead;
    }

    public void setUpcomingReminderDaysAhead(int upcomingReminderDaysAhead) {
        this.upcomingReminderDaysAhead = upcomingReminderDaysAhead;
    }

    public BigDecimal getCategoryChangeMinPercent() {
        return categoryChangeMinPercent;
    }

    public void setCategoryChangeMinPercent(BigDecimal categoryChangeMinPercent) {
        this.categoryChangeMinPercent = categoryChangeMinPercent;
    }

    public BigDecimal getCategoryChangeMinAmount() {
        return categoryChangeMinAmount;
    }

    public void setCategoryChangeMinAmount(BigDecimal categoryChangeMinAmount) {
        this.categoryChangeMinAmount = categoryChangeMinAmount;
    }

    public boolean isSchedulerEnabled() {
        return schedulerEnabled;
    }

    public void setSchedulerEnabled(boolean schedulerEnabled) {
        this.schedulerEnabled = schedulerEnabled;
    }
}
