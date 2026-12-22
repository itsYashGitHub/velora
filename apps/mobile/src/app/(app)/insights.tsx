import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { FinancialHealthIndicator } from "@velora/shared-types";
import {
  formatCurrencyAmount,
  formatShortDate,
  formatYearMonth,
  getCurrentYearMonth,
  getInsightCategoryLabel,
  getRecurringSourceLabel,
  shiftYearMonth,
} from "@velora/shared-utils";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ScreenHeader";
import { veloraApiClient } from "@/lib/api";
import { useAuth } from "@/lib/auth";

function statusLabel(status: FinancialHealthIndicator["status"]): string {
  switch (status) {
    case "GOOD":
      return "Healthy";
    case "WATCH":
      return "Watch";
    case "CAUTION":
      return "Attention";
    default:
      return "No baseline";
  }
}

function statusClass(status: FinancialHealthIndicator["status"]): string {
  switch (status) {
    case "GOOD":
      return "text-velora-positive dark:text-velora-dk-positive";
    case "WATCH":
      return "text-velora-terracotta dark:text-velora-dk-terracotta";
    case "CAUTION":
      return "text-velora-danger dark:text-velora-dk-danger";
    default:
      return "text-velora-ink-muted dark:text-velora-dk-ink-muted";
  }
}

export default function InsightsScreen() {
  const { user } = useAuth();
  const [selectedMonth, setSelectedMonth] = useState(getCurrentYearMonth());
  const fallbackCurrency = user?.preferences.preferredCurrency ?? "INR";

  const insightsQuery = useQuery({
    queryKey: ["insights", "overview", selectedMonth],
    queryFn: ({ signal }) => veloraApiClient.getInsightsOverview(selectedMonth, signal),
  });

  const data = insightsQuery.data;
  const currency = data?.preferredCurrency ?? fallbackCurrency;
  const spending = data?.spending;
  const projection = data?.projection;
  const health = data?.financialHealth;

  const healthItems: FinancialHealthIndicator[] = health
    ? [
        health.savingsRate,
        health.budgetUtilization,
        health.incomeVsExpenses,
        health.momSpendingChange,
        health.recurringCommitments,
        health.balanceComparison,
      ]
    : [];

  return (
    <SafeAreaView className="flex-1 bg-velora-canvas dark:bg-velora-dk-canvas">
      <ScrollView
        contentContainerClassName="px-5 py-4 gap-6"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          title="Insights"
          subtitle="Deterministic comparisons, projection & health"
        />

        {/* Month Switcher */}
        <View className="flex-row items-center justify-between rounded-xl border border-velora-border bg-velora-surface px-3 py-2 dark:border-velora-dk-border dark:bg-velora-dk-surface">
          <Pressable
            onPress={() => setSelectedMonth((m) => shiftYearMonth(m, -1))}
            className="min-h-[36px] justify-center px-3"
          >
            <Text className="text-sm font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
              ‹ Prev
            </Text>
          </Pressable>
          <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
            {formatYearMonth(selectedMonth)}
          </Text>
          <Pressable
            onPress={() => setSelectedMonth((m) => shiftYearMonth(m, 1))}
            className="min-h-[36px] justify-center px-3"
          >
            <Text className="text-sm font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
              Next ›
            </Text>
          </Pressable>
        </View>

        {insightsQuery.isPending ? (
          <View className="items-center py-12">
            <ActivityIndicator size="small" color="#5E7161" />
          </View>
        ) : insightsQuery.isError || !spending || !projection || !health ? (
          <View className="rounded-xl border border-velora-danger/30 bg-velora-danger-soft p-4 dark:bg-velora-dk-danger-soft">
            <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">
              Unable to load insights right now.
            </Text>
          </View>
        ) : (
          <>
            {/* Projected Month-End Balance */}
            <View className="gap-3 rounded-xl border border-velora-border bg-velora-surface p-5 dark:border-velora-dk-border dark:bg-velora-dk-surface">
              <View className="gap-1">
                <Text className="text-[11px] font-medium uppercase tracking-wider text-velora-ink-muted dark:text-velora-dk-ink-muted">
                  Projected month-end balance · estimate
                </Text>
                <Text
                  style={{ fontVariant: ["tabular-nums"] }}
                  className="text-[28px] font-medium text-velora-ink dark:text-velora-dk-ink"
                >
                  {projection.status === "AVAILABLE" && projection.projectedMonthEndBalance !== null
                    ? formatCurrencyAmount(projection.projectedMonthEndBalance, currency)
                    : projection.status === "UNCONFIGURED"
                      ? "Not configured"
                      : "Insufficient history"}
                </Text>
              </View>

              {projection.status !== "UNCONFIGURED" && (
                <View className="gap-2 border-t border-velora-border pt-3 dark:border-velora-dk-border">
                  <View className="flex-row justify-between">
                    <Text className="text-xs text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                      Current tracked balance
                    </Text>
                    <Text
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink"
                    >
                      {formatCurrencyAmount(projection.currentTrackedBalance, currency)}
                    </Text>
                  </View>
                  <View className="flex-row justify-between">
                    <Text className="text-xs text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                      + Expected income ({projection.upcomingIncomeItems.length})
                    </Text>
                    <Text
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="text-xs font-medium text-velora-positive dark:text-velora-dk-positive"
                    >
                      +{formatCurrencyAmount(projection.expectedRemainingIncome, currency)}
                    </Text>
                  </View>
                  <View className="flex-row justify-between">
                    <Text className="text-xs text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                      − Recurring expenses ({projection.upcomingExpenseItems.length})
                    </Text>
                    <Text
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink"
                    >
                      −{formatCurrencyAmount(projection.expectedRemainingRecurringExpenses, currency)}
                    </Text>
                  </View>
                  <View className="flex-row justify-between">
                    <Text className="text-xs text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                      − Est. variable spending
                    </Text>
                    <Text
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink"
                    >
                      {projection.status === "AVAILABLE"
                        ? `−${formatCurrencyAmount(projection.estimatedRemainingVariableExpenses, currency)}`
                        : "—"}
                    </Text>
                  </View>
                </View>
              )}

              <Text className="text-[11px] leading-4 text-velora-ink-muted dark:text-velora-dk-ink-muted">
                {projection.message}
              </Text>
              <Text className="text-[11px] leading-4 text-velora-ink-muted dark:text-velora-dk-ink-muted">
                {projection.disclaimer}
              </Text>
            </View>

            {/* Spending Insights */}
            <View className="gap-2 border-t border-velora-border pt-4 dark:border-velora-dk-border">
              <View className="gap-0.5">
                <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
                  Spending insights
                </Text>
                <Text className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                  {spending.comparisonLabel}
                </Text>
              </View>

              {spending.insights.length === 0 ? (
                <Text className="py-4 text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted">
                  No standout insights yet for this period.
                </Text>
              ) : (
                <View className="divide-y divide-velora-border dark:divide-velora-dk-border">
                  {spending.insights.map((insight) => (
                    <View key={insight.id} className="gap-1 py-3.5">
                      <View className="flex-row items-center justify-between gap-2">
                        <Text className="flex-1 text-xs font-semibold text-velora-ink dark:text-velora-dk-ink">
                          {insight.title}
                        </Text>
                        <Text className="text-[10px] uppercase text-velora-ink-muted dark:text-velora-dk-ink-muted">
                          {getInsightCategoryLabel(insight.category)}
                        </Text>
                      </View>
                      <Text className="text-xs leading-4 text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                        {insight.explanation}
                      </Text>
                      {insight.recommendedAction && (
                        <Text className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                          {insight.recommendedAction}
                        </Text>
                      )}
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* Financial Health Indicators */}
            <View className="gap-2 border-t border-velora-border pt-4 dark:border-velora-dk-border">
              <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
                Financial health indicators
              </Text>
              <View className="divide-y divide-velora-border dark:divide-velora-dk-border">
                {healthItems.map((item) => (
                  <View key={item.key} className="gap-1 py-3.5">
                    <View className="flex-row items-baseline justify-between">
                      <Text className="text-xs text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                        {item.label}
                      </Text>
                      <Text className={`text-[11px] font-medium ${statusClass(item.status)}`}>
                        {statusLabel(item.status)}
                      </Text>
                    </View>
                    <Text
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="text-lg font-medium text-velora-ink dark:text-velora-dk-ink"
                    >
                      {item.available && item.valueDisplay ? item.valueDisplay : "—"}
                    </Text>
                    <Text className="text-[11px] leading-4 text-velora-ink-muted dark:text-velora-dk-ink-muted">
                      {item.explanation}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Category Comparisons */}
            {spending.categoryComparisons.length > 0 && (
              <View className="gap-2 border-t border-velora-border pt-4 dark:border-velora-dk-border">
                <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
                  Category comparisons
                </Text>
                <View className="divide-y divide-velora-border dark:divide-velora-dk-border">
                  {spending.categoryComparisons.map((cat) => (
                    <View key={cat.categoryId} className="flex-row items-center justify-between py-3">
                      <View className="flex-1 pr-3">
                        <Text className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink">
                          {cat.categoryName}
                        </Text>
                        <Text
                          style={{ fontVariant: ["tabular-nums"] }}
                          className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted"
                        >
                          Prev {formatCurrencyAmount(cat.previousAmount, currency)}
                          {cat.threeMonthAverage !== null
                            ? ` · 3-mo avg ${formatCurrencyAmount(cat.threeMonthAverage, currency)}`
                            : ""}
                        </Text>
                      </View>
                      <View className="items-end">
                        <Text
                          style={{ fontVariant: ["tabular-nums"] }}
                          className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink"
                        >
                          {formatCurrencyAmount(cat.currentAmount, currency)}
                        </Text>
                        <Text className="text-[10px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                          {cat.sharePercent}% share
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Pending Recurring Details */}
            {projection.upcomingExpenseItems.length > 0 && (
              <View className="gap-2 border-t border-velora-border pt-4 dark:border-velora-dk-border">
                <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
                  Upcoming commitments in month
                </Text>
                <View className="divide-y divide-velora-border dark:divide-velora-dk-border">
                  {projection.upcomingExpenseItems.map((item) => (
                    <View
                      key={`${item.scheduleId}-${item.expectedDate}`}
                      className="flex-row items-center justify-between py-2.5"
                    >
                      <Text className="flex-1 pr-3 text-xs text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                        {item.name} ({getRecurringSourceLabel(item.sourceType)}) ·{" "}
                        {formatShortDate(item.expectedDate)}
                      </Text>
                      <Text
                        style={{ fontVariant: ["tabular-nums"] }}
                        className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink"
                      >
                        −{formatCurrencyAmount(item.amount, currency)}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
