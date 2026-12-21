import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { VeloraApiError } from "@velora/api-client";
import type { CategoryBudgetProgress } from "@velora/shared-types";
import {
  formatCurrencyAmount,
  formatYearMonth,
  getCurrentYearMonth,
  parseDecimalForVisual,
  shiftYearMonth,
} from "@velora/shared-utils";
import {
  extractFieldErrors,
  upsertCategoryBudgetSchema,
  upsertMonthlyBudgetSchema,
} from "@velora/validation";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FormInput } from "@/components/FormInput";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ScreenHeader } from "@/components/ScreenHeader";
import { veloraApiClient } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function BudgetsScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fallbackCurrency = user?.preferences.preferredCurrency ?? "INR";

  const [yearMonth, setYearMonth] = useState(getCurrentYearMonth());
  const [monthlyInput, setMonthlyInput] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [monthlyErrors, setMonthlyErrors] = useState<Record<string, string>>({});

  const [selectedCatId, setSelectedCatId] = useState("");
  const [catAmount, setCatAmount] = useState("");
  const [catErrors, setCatErrors] = useState<Record<string, string>>({});

  const [feedback, setFeedback] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const monthlyQuery = useQuery({
    queryKey: ["budgets", "monthly", yearMonth],
    queryFn: ({ signal }) => veloraApiClient.getMonthlyBudget(yearMonth, signal),
  });
  const historyQuery = useQuery({
    queryKey: ["budgets", "history"],
    queryFn: ({ signal }) => veloraApiClient.listMonthlyBudgetHistory(6, signal),
  });
  const catBudgetsQuery = useQuery({
    queryKey: ["budgets", "categories", yearMonth],
    queryFn: ({ signal }) => veloraApiClient.listCategoryBudgets(yearMonth, signal),
  });
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: ({ signal }) => veloraApiClient.listCategories("EXPENSE", signal),
  });

  useEffect(() => {
    const data = monthlyQuery.data;
    if (!data) return;
    if (data.configured) {
      setMonthlyInput(data.budgetAmount);
      setEnabled(data.enabled);
    } else {
      setMonthlyInput("");
      setEnabled(true);
    }
  }, [monthlyQuery.data]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["budgets"] }),
      queryClient.invalidateQueries({ queryKey: ["analytics"] }),
    ]);
  };

  const saveMonthlyMutation = useMutation({
    mutationFn: () => {
      const parsed = upsertMonthlyBudgetSchema.safeParse({
        yearMonth,
        budgetAmount: monthlyInput,
        enabled,
      });
      if (!parsed.success) {
        setMonthlyErrors(extractFieldErrors(parsed.error));
        throw new Error("VALIDATION");
      }
      setMonthlyErrors({});
      return veloraApiClient.upsertMonthlyBudget(parsed.data);
    },
    onSuccess: async () => {
      setApiError(null);
      setFeedback(`Saved budget for ${formatYearMonth(yearMonth, true)}.`);
      await invalidate();
    },
    onError: (err) => {
      if (err instanceof Error && err.message === "VALIDATION") return;
      setApiError(err instanceof VeloraApiError ? err.message : "Unable to save budget.");
    },
  });

  const saveCategoryMutation = useMutation({
    mutationFn: () => {
      const categoryId = selectedCatId || categoriesQuery.data?.[0]?.id || "";
      const parsed = upsertCategoryBudgetSchema.safeParse({
        yearMonth,
        categoryId,
        budgetAmount: catAmount,
      });
      if (!parsed.success) {
        setCatErrors(extractFieldErrors(parsed.error));
        throw new Error("VALIDATION");
      }
      setCatErrors({});
      return veloraApiClient.upsertCategoryBudget(parsed.data);
    },
    onSuccess: async () => {
      setApiError(null);
      setCatAmount("");
      setFeedback("Category limit saved.");
      await invalidate();
    },
    onError: (err) => {
      if (err instanceof Error && err.message === "VALIDATION") return;
      setApiError(err instanceof VeloraApiError ? err.message : "Unable to save category budget.");
    },
  });

  const deleteCatMutation = useMutation({
    mutationFn: (id: string) => veloraApiClient.deleteCategoryBudget(id),
    onSuccess: async () => {
      setApiError(null);
      setFeedback("Category limit removed.");
      await invalidate();
    },
    onError: (err) => {
      setApiError(err instanceof VeloraApiError ? err.message : "Unable to remove limit.");
    },
  });

  const confirmDelete = (cb: CategoryBudgetProgress) => {
    Alert.alert(
      "Remove limit?",
      `Remove the spending limit for "${cb.categoryName}" in ${formatYearMonth(yearMonth, true)}?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: () => deleteCatMutation.mutate(cb.id) },
      ]
    );
  };

  const monthly = monthlyQuery.data;
  const currency = monthly?.preferredCurrency ?? fallbackCurrency;
  const categories = categoriesQuery.data ?? [];
  const catBudgets = catBudgetsQuery.data ?? [];
  const history = historyQuery.data ?? [];

  const barClass = (status: string) =>
    status === "EXCEEDED"
      ? "bg-velora-danger dark:bg-velora-dk-danger"
      : status === "WARNING"
        ? "bg-velora-terracotta dark:bg-velora-dk-terracotta"
        : "bg-velora-sage dark:bg-velora-dk-sage";

  const textClass = (status: string) =>
    status === "EXCEEDED"
      ? "text-velora-danger dark:text-velora-dk-danger"
      : status === "WARNING"
        ? "text-velora-terracotta dark:text-velora-dk-terracotta"
        : "text-velora-ink-secondary dark:text-velora-dk-ink-secondary";

  return (
    <SafeAreaView className="flex-1 bg-velora-canvas dark:bg-velora-dk-canvas">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="px-5 py-4 gap-5"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <ScreenHeader title="Budgets" />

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

          {apiError && (
            <View className="rounded-lg border border-velora-danger/30 bg-velora-danger-soft px-3.5 py-2.5 dark:bg-velora-dk-danger-soft">
              <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">
                {apiError}
              </Text>
            </View>
          )}
          {feedback && (
            <View className="rounded-lg border border-velora-sage/30 bg-velora-sage-soft px-3.5 py-2.5 dark:bg-velora-dk-sage-soft">
              <Text className="text-xs text-velora-positive dark:text-velora-dk-positive">
                {feedback}
              </Text>
            </View>
          )}

          <View className="gap-4 rounded-xl border border-velora-border bg-velora-surface p-5 dark:border-velora-dk-border dark:bg-velora-dk-surface">
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
                Overall monthly budget
              </Text>
              {monthly?.configured && monthly.enabled && (
                <Text
                  style={{ fontVariant: ["tabular-nums"] }}
                  className={`text-xs font-medium ${textClass(monthly.status)}`}
                >
                  {monthly.utilizationPercent}% used
                </Text>
              )}
            </View>

            {monthly?.configured && monthly.enabled ? (
              <View className="gap-2">
                <View className="h-2 w-full overflow-hidden rounded-full bg-velora-subtle dark:bg-velora-dk-subtle">
                  <View
                    className={`h-full rounded-full ${barClass(monthly.status)}`}
                    style={{
                      width: `${Math.min(100, Math.max(0, parseDecimalForVisual(monthly.utilizationPercent)))}%`,
                    }}
                  />
                </View>
                <View className="flex-row justify-between">
                  <Text
                    style={{ fontVariant: ["tabular-nums"] }}
                    className="text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted"
                  >
                    {formatCurrencyAmount(monthly.spentAmount, currency)} /{" "}
                    {formatCurrencyAmount(monthly.budgetAmount, currency)}
                  </Text>
                  <Text
                    style={{ fontVariant: ["tabular-nums"] }}
                    className={`text-xs font-medium ${textClass(monthly.status)}`}
                  >
                    {monthly.status === "EXCEEDED" && monthly.exceededAmount !== "0.00"
                      ? `Over ${formatCurrencyAmount(monthly.exceededAmount, currency)}`
                      : `Left ${formatCurrencyAmount(monthly.remainingAmount, currency)}`}
                  </Text>
                </View>
              </View>
            ) : (
              <Text className="text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted">
                {monthly?.configured && !monthly.enabled
                  ? "Disabled for this month."
                  : `No limit set yet. Spent so far: ${formatCurrencyAmount(monthly?.spentAmount ?? "0.00", currency)}.`}
              </Text>
            )}

            <FormInput
              label={`Budget limit (${currency})`}
              keyboardType="decimal-pad"
              placeholder="25000.00"
              value={monthlyInput}
              onChangeText={setMonthlyInput}
              error={monthlyErrors.budgetAmount}
            />

            <Pressable
              onPress={() => setEnabled((prev) => !prev)}
              className="flex-row items-center justify-between rounded-lg border border-velora-border bg-velora-canvas px-3.5 py-2.5 dark:border-velora-dk-border dark:bg-velora-dk-canvas"
            >
              <Text className="text-xs text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                Enabled for {formatYearMonth(yearMonth, true)}
              </Text>
              <Text className="text-xs font-semibold text-velora-sage dark:text-velora-dk-sage">
                {enabled ? "ON" : "OFF"}
              </Text>
            </Pressable>

            <PrimaryButton
              label={saveMonthlyMutation.isPending ? "Saving..." : "Save budget"}
              loading={saveMonthlyMutation.isPending}
              onPress={() => saveMonthlyMutation.mutate()}
            />
          </View>

          <View className="gap-3.5 border-t border-velora-border pt-5 dark:border-velora-dk-border">
            <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
              Category limits
            </Text>

            <View className="flex-row flex-wrap gap-2">
              {categories.map((cat) => {
                const selected = (selectedCatId || categories[0]?.id) === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setSelectedCatId(cat.id)}
                    className={`rounded-lg border px-3 py-1.5 ${
                      selected
                        ? "border-velora-sage bg-velora-sage-soft dark:border-velora-dk-sage dark:bg-velora-dk-sage-soft"
                        : "border-velora-border bg-velora-surface dark:border-velora-dk-border dark:bg-velora-dk-surface"
                    }`}
                  >
                    <Text className="text-xs text-velora-ink dark:text-velora-dk-ink">
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <FormInput
              label={`Limit (${currency})`}
              keyboardType="decimal-pad"
              placeholder="5000.00"
              value={catAmount}
              onChangeText={setCatAmount}
              error={catErrors.budgetAmount}
            />

            <PrimaryButton
              label={saveCategoryMutation.isPending ? "Saving..." : "Save category limit"}
              variant="secondary"
              loading={saveCategoryMutation.isPending}
              onPress={() => saveCategoryMutation.mutate()}
            />

            {catBudgets.length > 0 && (
              <View className="divide-y divide-velora-border border-y border-velora-border pt-1 dark:divide-velora-dk-border dark:border-velora-dk-border">
                {catBudgets.map((cb) => (
                  <View key={cb.id} className="gap-1.5 py-3.5">
                    <View className="flex-row items-center justify-between">
                      <Text className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink">
                        {cb.categoryName}
                      </Text>
                      <Pressable onPress={() => confirmDelete(cb)}>
                        <Text className="text-[11px] font-medium text-velora-danger dark:text-velora-dk-danger">
                          Remove
                        </Text>
                      </Pressable>
                    </View>
                    <View className="h-1.5 w-full overflow-hidden rounded-full bg-velora-subtle dark:bg-velora-dk-subtle">
                      <View
                        className={`h-full rounded-full ${barClass(cb.status)}`}
                        style={{
                          width: `${Math.min(100, Math.max(0, parseDecimalForVisual(cb.utilizationPercent)))}%`,
                        }}
                      />
                    </View>
                    <View className="flex-row justify-between">
                      <Text
                        style={{ fontVariant: ["tabular-nums"] }}
                        className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted"
                      >
                        {formatCurrencyAmount(cb.spentAmount, currency)} /{" "}
                        {formatCurrencyAmount(cb.budgetAmount, currency)}
                      </Text>
                      <Text
                        style={{ fontVariant: ["tabular-nums"] }}
                        className={`text-[11px] font-medium ${textClass(cb.status)}`}
                      >
                        {cb.utilizationPercent}%
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>

          {history.length > 0 && (
            <View className="gap-2 border-t border-velora-border pt-5 dark:border-velora-dk-border">
              <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
                Budget history
              </Text>
              <View className="divide-y divide-velora-border border-y border-velora-border dark:divide-velora-dk-border dark:border-velora-dk-border">
                {history.map((item) => (
                  <Pressable
                    key={item.yearMonth}
                    onPress={() => setYearMonth(item.yearMonth)}
                    className="flex-row items-center justify-between py-3"
                  >
                    <Text className="text-xs font-medium text-velora-sage dark:text-velora-dk-sage">
                      {formatYearMonth(item.yearMonth, true)}
                    </Text>
                    <Text
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="text-xs text-velora-ink-secondary dark:text-velora-dk-ink-secondary"
                    >
                      {formatCurrencyAmount(item.spentAmount, currency)} /{" "}
                      {item.enabled ? formatCurrencyAmount(item.budgetAmount, currency) : "Off"}
                    </Text>
                    <Text
                      style={{ fontVariant: ["tabular-nums"] }}
                      className={`text-xs font-medium ${textClass(item.status)}`}
                    >
                      {item.enabled ? `${item.utilizationPercent}%` : "Off"}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
