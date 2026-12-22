import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { VeloraApiError } from "@velora/api-client";
import {
  formatCurrencyAmount,
  formatShortDate,
  formatUtcTimestamp,
  formatYearMonth,
  getCurrentYearMonth,
  getInitials,
  getPaymentMethodLabel,
  getRecurringSourceLabel,
  getTodayIsoDate,
  parseDecimalForVisual,
} from "@velora/shared-utils";
import { createFinancialProfileSchema, extractFieldErrors } from "@velora/validation";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FormInput } from "@/components/FormInput";
import { PrimaryButton } from "@/components/PrimaryButton";
import { veloraApiClient } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function AuthenticatedHomeScreen() {
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();
  const { colorScheme, toggleColorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";
  const currentMonth = getCurrentYearMonth();

  const [openingBalance, setOpeningBalance] = useState("");
  const [openingBalanceDate, setOpeningBalanceDate] = useState(getTodayIsoDate());
  const [setupErrors, setSetupErrors] = useState<Record<string, string>>({});
  const [setupApiError, setSetupApiError] = useState<string | null>(null);
  const [isSavingSetup, setIsSavingSetup] = useState(false);

  const balanceQuery = useQuery({
    queryKey: ["balance-summary"],
    queryFn: ({ signal }) => veloraApiClient.getBalanceSummary(signal),
  });

  const configured = Boolean(balanceQuery.data?.configured);

  const recentQuery = useQuery({
    queryKey: ["transactions", "recent"],
    queryFn: ({ signal }) =>
      veloraApiClient.listTransactions(
        { page: 0, size: 5, sortBy: "transactionDate", sortDir: "desc" },
        signal
      ),
    enabled: configured,
  });

  const monthlyQuery = useQuery({
    queryKey: ["analytics", "monthly-summary", currentMonth],
    queryFn: ({ signal }) => veloraApiClient.getMonthlyAnalyticsSummary(currentMonth, signal),
    enabled: configured,
  });

  const upcomingQuery = useQuery({
    queryKey: ["recurring", "upcoming"],
    queryFn: ({ signal }) => veloraApiClient.getUpcomingRecurring(30, signal),
    enabled: configured,
  });

  const insightsQuery = useQuery({
    queryKey: ["insights", "overview", currentMonth],
    queryFn: ({ signal }) => veloraApiClient.getInsightsOverview(currentMonth, signal),
    enabled: configured,
    retry: 0,
  });

  const healthQuery = useQuery({
    queryKey: ["system-health"],
    queryFn: ({ signal }) => veloraApiClient.getHealth(signal),
    retry: 1,
  });

  const isHealthy = healthQuery.data?.status === "UP" && healthQuery.data.database.status === "UP";
  const firstName = user?.fullName.split(/\s+/)[0] ?? "there";
  const summary = balanceQuery.data;
  const currency = summary?.preferredCurrency ?? user?.preferences.preferredCurrency ?? "INR";
  const recentItems = recentQuery.data?.items ?? [];
  const monthly = monthlyQuery.data;
  const budget = monthly?.budget;
  const upcoming = upcomingQuery.data;
  const insightsOverview = insightsQuery.data;
  const unreadCount = insightsOverview?.unreadNotifications ?? 0;

  const handleSetupSubmit = async () => {
    if (isSavingSetup) return;
    setSetupApiError(null);
    const parsed = createFinancialProfileSchema.safeParse({
      openingBalance,
      openingBalanceDate,
    });
    if (!parsed.success) {
      setSetupErrors(extractFieldErrors(parsed.error));
      return;
    }

    setSetupErrors({});
    setIsSavingSetup(true);
    try {
      await veloraApiClient.createFinancialProfile(parsed.data);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["balance-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["financial-profile"] }),
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
      ]);
    } catch (error) {
      setSetupApiError(
        error instanceof VeloraApiError
          ? error.message
          : "Unable to save opening balance right now."
      );
    } finally {
      setIsSavingSetup(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <SafeAreaView className="flex-1 bg-velora-canvas dark:bg-velora-dk-canvas">
      <ScrollView
        contentContainerClassName="px-5 py-5 gap-6"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Bar */}
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-3">
            <Pressable
              onPress={() => router.push("/profile")}
              className="h-9 w-9 items-center justify-center rounded-lg bg-velora-sage-soft dark:bg-velora-dk-sage-soft"
            >
              <Text className="text-xs font-semibold text-velora-sage dark:text-velora-dk-sage">
                {getInitials(user?.fullName ?? "Velora")}
              </Text>
            </Pressable>
            <View>
              <Text className="text-[11px] uppercase tracking-wider text-velora-ink-muted dark:text-velora-dk-ink-muted">
                {formatYearMonth(currentMonth, true)}
              </Text>
              <Text className="text-[15px] font-semibold text-velora-ink dark:text-velora-dk-ink">
                Hi, {firstName}
              </Text>
            </View>
          </View>

          <View className="flex-row items-center gap-1">
            <Pressable
              onPress={toggleColorScheme}
              accessibilityRole="button"
              className="rounded-lg px-2.5 py-1.5"
            >
              <Text className="text-xs font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                {isDark ? "Light" : "Dark"}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void handleLogout()}
              accessibilityRole="button"
              className="rounded-lg border border-velora-border-strong bg-velora-surface px-2.5 py-1.5 dark:border-velora-dk-border-strong dark:bg-velora-dk-surface"
            >
              <Text className="text-xs font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                Sign out
              </Text>
            </Pressable>
          </View>
        </View>

        {balanceQuery.isPending ? (
          <View className="items-center border-y border-velora-border py-10 dark:border-velora-dk-border">
            <ActivityIndicator size="small" color="#5E7161" />
          </View>
        ) : balanceQuery.isError ? (
          <View className="gap-3 rounded-xl border border-velora-danger/30 bg-velora-danger-soft p-4 dark:bg-velora-dk-danger-soft">
            <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">
              {balanceQuery.error instanceof VeloraApiError
                ? balanceQuery.error.message
                : "Unable to load balance summary."}
            </Text>
            <PrimaryButton
              label="Retry"
              variant="secondary"
              onPress={() => void balanceQuery.refetch()}
            />
          </View>
        ) : !summary?.configured ? (
          <View className="gap-4 rounded-xl border border-velora-border bg-velora-surface p-5 dark:border-velora-dk-border dark:bg-velora-dk-surface">
            <View className="gap-1">
              <Text className="text-[11px] font-medium uppercase tracking-wider text-velora-ink-muted dark:text-velora-dk-ink-muted">
                Getting started
              </Text>
              <Text className="text-lg font-semibold text-velora-ink dark:text-velora-dk-ink">
                Set your opening balance
              </Text>
              <Text className="text-xs leading-5 text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                Enter the total money you currently have. This baseline is not counted as income.
              </Text>
            </View>

            {setupApiError && (
              <View className="rounded-lg border border-velora-danger/30 bg-velora-danger-soft px-3.5 py-2.5 dark:bg-velora-dk-danger-soft">
                <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">
                  {setupApiError}
                </Text>
              </View>
            )}

            <FormInput
              label={`Opening balance (${currency})`}
              placeholder="20000.00"
              keyboardType="decimal-pad"
              value={openingBalance}
              onChangeText={setOpeningBalance}
              error={setupErrors.openingBalance}
            />
            <FormInput
              label="Opening balance date (YYYY-MM-DD)"
              placeholder="2026-12-21"
              value={openingBalanceDate}
              onChangeText={setOpeningBalanceDate}
              error={setupErrors.openingBalanceDate}
            />
            <PrimaryButton
              label={isSavingSetup ? "Saving..." : "Start tracking"}
              onPress={() => void handleSetupSubmit()}
              loading={isSavingSetup}
            />
          </View>
        ) : (
          <>
            {/* Editorial Balance Band */}
            <View className="gap-5 border-y border-velora-border py-6 dark:border-velora-dk-border">
              <View className="gap-1.5">
                <Text className="text-xs font-medium text-velora-ink-muted dark:text-velora-dk-ink-muted">
                  Overall tracked balance
                </Text>
                <Text
                  style={{ fontVariant: ["tabular-nums"] }}
                  className="text-[36px] font-medium tracking-tight text-velora-ink dark:text-velora-dk-ink"
                >
                  {formatCurrencyAmount(summary.trackedBalance, currency)}
                </Text>
                <Text className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                  Opening {formatCurrencyAmount(summary.openingBalance, currency)}
                  {summary.openingBalanceDate
                    ? ` · from ${formatShortDate(summary.openingBalanceDate)}`
                    : ""}
                </Text>
              </View>

              <View className="flex-row gap-6 border-t border-velora-border pt-4 dark:border-velora-dk-border">
                <View className="flex-1">
                  <Text className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                    Income
                  </Text>
                  <Text
                    style={{ fontVariant: ["tabular-nums"] }}
                    className="mt-1 text-lg font-medium text-velora-positive dark:text-velora-dk-positive"
                  >
                    {formatCurrencyAmount(monthly?.totalIncome ?? summary.totalIncome, currency)}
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
                    {formatCurrencyAmount(monthly?.totalExpenses ?? summary.totalExpenses, currency)}
                  </Text>
                </View>
              </View>

              <Text className="text-[11px] leading-4 text-velora-ink-muted dark:text-velora-dk-ink-muted">
                {summary.disclaimer}
              </Text>
            </View>

            {/* Primary Action + Horizontal Nav Strip */}
            <View className="gap-3">
              <PrimaryButton
                label="Add transaction"
                onPress={() => router.push("/transactions/new")}
              />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-2"
              >
                {(
                  [
                    { label: "Ledger", href: "/transactions" },
                    { label: "Velora AI", href: "/ai" },
                    { label: "Insights", href: "/insights" },
                    { label: unreadCount > 0 ? `Alerts (${unreadCount})` : "Alerts", href: "/notifications" },
                    { label: "Budgets", href: "/budgets" },
                    { label: "Recurring", href: "/recurring" },
                    { label: "Analytics", href: "/analytics" },
                    { label: "Categories", href: "/categories" },
                    { label: "Profile", href: "/profile" },
                  ] as const
                ).map((item) => (
                  <Pressable
                    key={item.href}
                    onPress={() => router.push(item.href)}
                    className="min-h-[38px] justify-center rounded-lg border border-velora-border-strong bg-velora-surface px-3.5 py-2 active:opacity-75 dark:border-velora-dk-border-strong dark:bg-velora-dk-surface"
                  >
                    <Text className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink">
                      {item.label}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>

            {/* Insights & Outlook Snapshot */}
            {insightsOverview && (
              <Pressable
                onPress={() => router.push("/insights")}
                className="gap-2.5 rounded-xl border border-velora-border bg-velora-surface p-4 dark:border-velora-dk-border dark:bg-velora-dk-surface"
              >
                <View className="flex-row items-center justify-between">
                  <Text className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink">
                    Outlook &amp; insights
                  </Text>
                  <Text className="text-xs text-velora-sage dark:text-velora-dk-sage">
                    Details ›
                  </Text>
                </View>
                <View className="flex-row gap-4 pt-0.5">
                  <View className="flex-1">
                    <Text className="text-[10px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                      Est. month-end
                    </Text>
                    <Text
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="mt-0.5 text-sm font-semibold text-velora-ink dark:text-velora-dk-ink"
                    >
                      {insightsOverview.projection.status === "AVAILABLE" &&
                      insightsOverview.projection.projectedMonthEndBalance !== null
                        ? formatCurrencyAmount(
                            insightsOverview.projection.projectedMonthEndBalance,
                            currency
                          )
                        : "Needs history"}
                    </Text>
                  </View>
                  <View className="flex-1">
                    <Text className="text-[10px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                      Savings rate
                    </Text>
                    <Text
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="mt-0.5 text-sm font-semibold text-velora-ink dark:text-velora-dk-ink"
                    >
                      {insightsOverview.financialHealth.savingsRate.available &&
                      insightsOverview.financialHealth.savingsRate.valueDisplay
                        ? insightsOverview.financialHealth.savingsRate.valueDisplay
                        : "—"}
                    </Text>
                  </View>
                </View>
                {insightsOverview.spending.insights[0] && (
                  <Text
                    numberOfLines={2}
                    className="border-t border-velora-border pt-2 text-[11px] leading-4 text-velora-ink-secondary dark:border-velora-dk-border dark:text-velora-dk-ink-secondary"
                  >
                    {insightsOverview.spending.insights[0].explanation}
                  </Text>
                )}
              </Pressable>
            )}

            {/* Budget Progress */}
            {budget?.configured && budget.enabled && (
              <Pressable
                onPress={() => router.push("/budgets")}
                className="gap-2.5 rounded-xl border border-velora-border bg-velora-surface p-4 dark:border-velora-dk-border dark:bg-velora-dk-surface"
              >
                <View className="flex-row items-center justify-between">
                  <Text className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink">
                    Monthly budget · {formatYearMonth(currentMonth, true)}
                  </Text>
                  <Text
                    style={{ fontVariant: ["tabular-nums"] }}
                    className={`text-xs font-medium ${
                      budget.status === "EXCEEDED"
                        ? "text-velora-danger dark:text-velora-dk-danger"
                        : budget.status === "WARNING"
                          ? "text-velora-terracotta dark:text-velora-dk-terracotta"
                          : "text-velora-ink-secondary dark:text-velora-dk-ink-secondary"
                    }`}
                  >
                    {budget.utilizationPercent}%
                  </Text>
                </View>
                <View className="h-2 w-full overflow-hidden rounded-full bg-velora-subtle dark:bg-velora-dk-subtle">
                  <View
                    className={`h-full rounded-full ${
                      budget.status === "EXCEEDED"
                        ? "bg-velora-danger dark:bg-velora-dk-danger"
                        : budget.status === "WARNING"
                          ? "bg-velora-terracotta dark:bg-velora-dk-terracotta"
                          : "bg-velora-sage dark:bg-velora-dk-sage"
                    }`}
                    style={{
                      width: `${Math.min(100, Math.max(0, parseDecimalForVisual(budget.utilizationPercent)))}%`,
                    }}
                  />
                </View>
                <Text
                  style={{ fontVariant: ["tabular-nums"] }}
                  className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted"
                >
                  {formatCurrencyAmount(budget.spentAmount, currency)} of{" "}
                  {formatCurrencyAmount(budget.budgetAmount, currency)} spent
                </Text>
              </Pressable>
            )}

            {/* Upcoming */}
            {upcoming &&
              (upcoming.upcomingIncome.length > 0 || upcoming.upcomingExpenses.length > 0) && (
                <Pressable
                  onPress={() => router.push("/recurring")}
                  className="gap-2 border-t border-velora-border pt-4 dark:border-velora-dk-border"
                >
                  <View className="flex-row items-center justify-between">
                    <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
                      Upcoming · 30 days
                    </Text>
                    <Text className="text-xs text-velora-sage dark:text-velora-dk-sage">
                      Manage ›
                    </Text>
                  </View>
                  <View className="flex-row justify-between pt-1">
                    <Text
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="text-xs text-velora-positive dark:text-velora-dk-positive"
                    >
                      Income +{formatCurrencyAmount(upcoming.totalUpcomingIncome, currency)}
                    </Text>
                    <Text
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="text-xs text-velora-ink-secondary dark:text-velora-dk-ink-secondary"
                    >
                      Payments −{formatCurrencyAmount(upcoming.totalUpcomingExpenses, currency)}
                    </Text>
                  </View>
                </Pressable>
              )}

            {/* Recent Transactions Ledger */}
            <View className="gap-2 border-t border-velora-border pt-4 dark:border-velora-dk-border">
              <View className="flex-row items-center justify-between pb-1">
                <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
                  Recent transactions
                </Text>
                <Pressable onPress={() => router.push("/transactions")}>
                  <Text className="text-xs text-velora-sage dark:text-velora-dk-sage">
                    View ledger ›
                  </Text>
                </Pressable>
              </View>

              {recentQuery.isPending ? (
                <View className="items-center py-6">
                  <ActivityIndicator size="small" color="#5E7161" />
                </View>
              ) : recentItems.length === 0 ? (
                <Text className="py-6 text-center text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted">
                  No transactions yet. Tap Add transaction above.
                </Text>
              ) : (
                <View className="divide-y divide-velora-border dark:divide-velora-dk-border">
                  {recentItems.map((tx) => {
                    const isIncome = tx.type === "INCOME";
                    return (
                      <Pressable
                        key={tx.id}
                        onPress={() =>
                          router.push({ pathname: "/transactions/[id]", params: { id: tx.id } })
                        }
                        className="flex-row items-center justify-between py-3.5 active:opacity-65"
                      >
                        <View className="mr-3 flex-1">
                          <Text
                            className="text-sm font-medium text-velora-ink dark:text-velora-dk-ink"
                            numberOfLines={1}
                          >
                            {tx.description}
                          </Text>
                          <Text className="mt-0.5 text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted">
                            {tx.categoryName} · {getPaymentMethodLabel(tx.paymentMethod)} ·{" "}
                            {formatShortDate(tx.transactionDate)}
                          </Text>
                          {tx.isRecurring && tx.recurringSourceType && (
                            <Text className="mt-0.5 text-[10px] font-medium text-velora-sage dark:text-velora-dk-sage">
                              {getRecurringSourceLabel(tx.recurringSourceType)}
                            </Text>
                          )}
                        </View>
                        <Text
                          style={{ fontVariant: ["tabular-nums"] }}
                          className={`text-sm font-medium ${
                            isIncome
                              ? "text-velora-positive dark:text-velora-dk-positive"
                              : "text-velora-ink dark:text-velora-dk-ink"
                          }`}
                        >
                          {isIncome ? "+" : "−"}
                          {formatCurrencyAmount(tx.amount, currency)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          </>
        )}

        {/* Quiet Connection Footer */}
        <View className="flex-row items-center justify-between border-t border-velora-border pt-4 dark:border-velora-dk-border">
          <Text className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
            {healthQuery.isPending
              ? "Checking connection…"
              : isHealthy
                ? `Synced · ${formatUtcTimestamp(healthQuery.data!.timestamp)}`
                : "Offline"}
          </Text>
          <Pressable onPress={() => void healthQuery.refetch()}>
            <Text className="text-[11px] font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
              Verify
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
