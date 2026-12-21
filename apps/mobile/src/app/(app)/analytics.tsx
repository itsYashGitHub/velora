import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  SPENDING_CHART_COLORS,
  formatCurrencyAmount,
  formatYearMonth,
  getCurrentYearMonth,
  parseDecimalForVisual,
  shiftYearMonth,
} from "@velora/shared-utils";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "@/components/ScreenHeader";
import { veloraApiClient } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function AnalyticsScreen() {
  const { user } = useAuth();
  const fallbackCurrency = user?.preferences.preferredCurrency ?? "INR";
  const [yearMonth, setYearMonth] = useState(getCurrentYearMonth());

  const summaryQuery = useQuery({
    queryKey: ["analytics", "monthly-summary", yearMonth],
    queryFn: ({ signal }) => veloraApiClient.getMonthlyAnalyticsSummary(yearMonth, signal),
  });
  const spendingQuery = useQuery({
    queryKey: ["analytics", "category-spending", yearMonth],
    queryFn: ({ signal }) => veloraApiClient.getCategorySpending(yearMonth, signal),
  });
  const comparisonQuery = useQuery({
    queryKey: ["analytics", "monthly-comparison", yearMonth],
    queryFn: ({ signal }) => veloraApiClient.getMonthlyComparison(yearMonth, 6, signal),
  });

  const summary = summaryQuery.data;
  const spending = spendingQuery.data;
  const comparison = comparisonQuery.data;
  const currency = summary?.preferredCurrency ?? fallbackCurrency;
  const categories = spending?.categories ?? [];
  const months = comparison?.months ?? [];
  const maxBar = Math.max(
    1,
    ...months.flatMap((m) => [
      parseDecimalForVisual(m.totalIncome),
      parseDecimalForVisual(m.totalExpenses),
    ])
  );

  return (
    <SafeAreaView className="flex-1 bg-velora-canvas dark:bg-velora-dk-canvas">
      <ScrollView
        contentContainerClassName="px-5 py-4 gap-6"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title="Analytics" />

        <View className="flex-row items-center justify-between rounded-lg border border-velora-border-strong bg-velora-surface p-1 dark:border-velora-dk-border-strong dark:bg-velora-dk-surface">
          <Pressable
            onPress={() => setYearMonth((m) => shiftYearMonth(m, -1))}
            className="rounded-md px-4 py-2"
          >
            <Text className="text-xs font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
              ‹ Prev
            </Text>
          </Pressable>
          <Text className="text-xs font-semibold text-velora-ink dark:text-velora-dk-ink">
            {formatYearMonth(yearMonth)}
          </Text>
          <Pressable
            onPress={() => setYearMonth((m) => shiftYearMonth(m, 1))}
            className="rounded-md px-4 py-2"
          >
            <Text className="text-xs font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
              Next ›
            </Text>
          </Pressable>
        </View>

        <View className="gap-4 border-y border-velora-border py-5 dark:border-velora-dk-border">
          <View className="flex-row gap-6">
            <View className="flex-1">
              <Text className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                Income
              </Text>
              <Text
                style={{ fontVariant: ["tabular-nums"] }}
                className="mt-1 text-lg font-medium text-velora-positive dark:text-velora-dk-positive"
              >
                {formatCurrencyAmount(summary?.totalIncome ?? "0.00", currency)}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                Expenses
              </Text>
              <Text
                style={{ fontVariant: ["tabular-nums"] }}
                className="mt-1 text-lg font-medium text-velora-ink dark:text-velora-dk-ink"
              >
                {formatCurrencyAmount(summary?.totalExpenses ?? "0.00", currency)}
              </Text>
            </View>
          </View>
          <View className="flex-row gap-6 border-t border-velora-border pt-4 dark:border-velora-dk-border">
            <View className="flex-1">
              <Text className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                Net savings
              </Text>
              <Text
                style={{ fontVariant: ["tabular-nums"] }}
                className="mt-1 text-lg font-medium text-velora-ink dark:text-velora-dk-ink"
              >
                {formatCurrencyAmount(summary?.netSavings ?? "0.00", currency)}
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                Budget used
              </Text>
              <Text
                style={{ fontVariant: ["tabular-nums"] }}
                className="mt-1 text-lg font-medium text-velora-ink dark:text-velora-dk-ink"
              >
                {summary?.budget.configured && summary.budget.enabled
                  ? `${summary.budget.utilizationPercent}%`
                  : "—"}
              </Text>
            </View>
          </View>
        </View>

        <View className="gap-3.5">
          <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
            Expense breakdown
          </Text>

          {spendingQuery.isPending ? (
            <ActivityIndicator size="small" color="#5E7161" />
          ) : categories.length === 0 ? (
            <Text className="border-t border-dashed border-velora-border py-6 text-xs text-velora-ink-muted dark:border-velora-dk-border dark:text-velora-dk-ink-muted">
              No expenses recorded for {formatYearMonth(yearMonth)}.
            </Text>
          ) : (
            <>
              <View className="h-3 w-full flex-row overflow-hidden rounded-full bg-velora-subtle dark:bg-velora-dk-subtle">
                {categories.map((cat, idx) => (
                  <View
                    key={cat.categoryId}
                    style={{
                      width: `${Math.max(0, parseDecimalForVisual(cat.percentage))}%`,
                      backgroundColor: SPENDING_CHART_COLORS[idx % SPENDING_CHART_COLORS.length],
                    }}
                  />
                ))}
              </View>

              <View className="divide-y divide-velora-border border-y border-velora-border dark:divide-velora-dk-border dark:border-velora-dk-border">
                {categories.map((cat, idx) => {
                  const color = SPENDING_CHART_COLORS[idx % SPENDING_CHART_COLORS.length];
                  return (
                    <View
                      key={cat.categoryId}
                      className="flex-row items-center justify-between py-3"
                    >
                      <View className="flex-row items-center gap-2.5">
                        <View
                          className="h-2.5 w-2.5 rounded-[3px]"
                          style={{ backgroundColor: color }}
                        />
                        <Text className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink">
                          {cat.categoryName}
                        </Text>
                      </View>
                      <Text
                        style={{ fontVariant: ["tabular-nums"] }}
                        className="text-xs text-velora-ink-secondary dark:text-velora-dk-ink-secondary"
                      >
                        {formatCurrencyAmount(cat.amount, currency)} · {cat.percentage}%
                      </Text>
                    </View>
                  );
                })}
              </View>
            </>
          )}
        </View>

        <View className="gap-4 border-t border-velora-border pt-5 dark:border-velora-dk-border">
          <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
            Income vs expenses
          </Text>
          {comparisonQuery.isPending ? (
            <ActivityIndicator size="small" color="#5E7161" />
          ) : (
            <View className="gap-3">
              <View className="flex-row gap-4">
                <View className="flex-row items-center gap-1.5">
                  <View className="h-2.5 w-2.5 rounded-[3px] bg-velora-sage dark:bg-velora-dk-sage" />
                  <Text className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                    Income
                  </Text>
                </View>
                <View className="flex-row items-center gap-1.5">
                  <View className="h-2.5 w-2.5 rounded-[3px] bg-velora-terracotta dark:bg-velora-dk-terracotta" />
                  <Text className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                    Expenses
                  </Text>
                </View>
              </View>

              <View className="flex-row items-end justify-between gap-2 border-b border-velora-border pb-2.5 pt-2 dark:border-velora-dk-border">
                {months.map((m) => {
                  const incH = Math.max(
                    4,
                    Math.round((parseDecimalForVisual(m.totalIncome) / maxBar) * 96)
                  );
                  const expH = Math.max(
                    4,
                    Math.round((parseDecimalForVisual(m.totalExpenses) / maxBar) * 96)
                  );
                  return (
                    <View key={m.yearMonth} className="flex-1 items-center gap-1.5">
                      <View className="h-24 flex-row items-end gap-1">
                        <View
                          className="w-2.5 rounded-t-[2px] bg-velora-sage dark:bg-velora-dk-sage"
                          style={{ height: m.totalIncome === "0.00" ? 3 : incH }}
                        />
                        <View
                          className="w-2.5 rounded-t-[2px] bg-velora-terracotta dark:bg-velora-dk-terracotta"
                          style={{ height: m.totalExpenses === "0.00" ? 3 : expH }}
                        />
                      </View>
                      <Text className="text-[10px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                        {formatYearMonth(m.yearMonth, true).split(" ")[0]}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
