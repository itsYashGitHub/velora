import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { VeloraApiError } from "@velora/api-client";
import type {
  PaymentMethod,
  RecurrenceFrequency,
  RecurringExpenseKind,
} from "@velora/shared-types";
import {
  MONTH_OPTIONS,
  PAYMENT_METHODS,
  formatCurrencyAmount,
  formatOrdinalDay,
  formatShortDate,
  getRecurringSourceLabel,
  getTodayIsoDate,
} from "@velora/shared-utils";
import {
  createRecurringExpenseSchema,
  createRecurringIncomeSchema,
  extractFieldErrors,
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

type Tab = "INCOME" | "EMI" | "SUBSCRIPTION";

export default function RecurringScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const currency = user?.preferences.preferredCurrency ?? "INR";

  const [activeTab, setActiveTab] = useState<Tab>("INCOME");
  const [name, setName] = useState("");
  const [merchantOrLender, setMerchantOrLender] = useState("");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [expectedDay, setExpectedDay] = useState("1");
  const [frequency, setFrequency] = useState<RecurrenceFrequency>("MONTHLY");
  const [billingMonth, setBillingMonth] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("BANK_TRANSFER");
  const [startDate, setStartDate] = useState(getTodayIsoDate());
  const [endDate, setEndDate] = useState("");
  const [totalInstallments, setTotalInstallments] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: ({ signal }) => veloraApiClient.listCategories(undefined, signal),
  });
  const incomeQuery = useQuery({
    queryKey: ["recurring", "income"],
    queryFn: ({ signal }) => veloraApiClient.listRecurringIncome(signal),
  });
  const expenseQuery = useQuery({
    queryKey: ["recurring", "expenses"],
    queryFn: ({ signal }) => veloraApiClient.listRecurringExpenses(undefined, signal),
  });
  const upcomingQuery = useQuery({
    queryKey: ["recurring", "upcoming"],
    queryFn: ({ signal }) => veloraApiClient.getUpcomingRecurring(30, signal),
  });

  const availableCategories = useMemo(() => {
    const type = activeTab === "INCOME" ? "INCOME" : "EXPENSE";
    return (categoriesQuery.data ?? []).filter((c) => c.type === type);
  }, [categoriesQuery.data, activeTab]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["recurring"] }),
      queryClient.invalidateQueries({ queryKey: ["transactions"] }),
      queryClient.invalidateQueries({ queryKey: ["balance-summary"] }),
      queryClient.invalidateQueries({ queryKey: ["analytics"] }),
      queryClient.invalidateQueries({ queryKey: ["budgets"] }),
      queryClient.invalidateQueries({ queryKey: ["insights"] }),
      queryClient.invalidateQueries({ queryKey: ["notifications"] }),
    ]);
  };

  const resetForm = (tab: Tab) => {
    setName("");
    setMerchantOrLender("");
    setAmount("");
    setCategoryId("");
    setExpectedDay("1");
    setFrequency("MONTHLY");
    setBillingMonth(1);
    setPaymentMethod(tab === "INCOME" ? "BANK_TRANSFER" : "UPI");
    setStartDate(getTodayIsoDate());
    setEndDate("");
    setTotalInstallments("");
    setFieldErrors({});
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const resolvedCatId = categoryId || availableCategories[0]?.id || "";
      if (activeTab === "INCOME") {
        const parsed = createRecurringIncomeSchema.safeParse({
          name,
          expectedAmount: amount,
          categoryId: resolvedCatId,
          expectedDayOfMonth: expectedDay,
          paymentMethod,
          startDate,
          endDate: endDate.trim() || undefined,
        });
        if (!parsed.success) {
          setFieldErrors(extractFieldErrors(parsed.error));
          throw new Error("VALIDATION");
        }
        setFieldErrors({});
        return veloraApiClient.createRecurringIncome(parsed.data);
      }

      const kind: RecurringExpenseKind = activeTab === "EMI" ? "EMI" : "SUBSCRIPTION";
      const effFreq: RecurrenceFrequency = kind === "EMI" ? "MONTHLY" : frequency;
      const parsed = createRecurringExpenseSchema.safeParse({
        kind,
        name,
        merchantOrLender: merchantOrLender.trim() || undefined,
        amount,
        categoryId: resolvedCatId,
        frequency: effFreq,
        expectedDayOfMonth: expectedDay,
        billingMonth: effFreq === "YEARLY" ? billingMonth : undefined,
        paymentMethod,
        startDate,
        endDate: endDate.trim() || undefined,
        totalInstallments:
          kind === "EMI" && totalInstallments.trim() ? totalInstallments : undefined,
      });
      if (!parsed.success) {
        setFieldErrors(extractFieldErrors(parsed.error));
        throw new Error("VALIDATION");
      }
      setFieldErrors({});
      return veloraApiClient.createRecurringExpense(parsed.data);
    },
    onSuccess: async () => {
      setApiError(null);
      setFeedback("Schedule saved.");
      resetForm(activeTab);
      await invalidate();
    },
    onError: (err) => {
      if (err instanceof Error && err.message === "VALIDATION") return;
      setApiError(err instanceof VeloraApiError ? err.message : "Unable to save schedule.");
    },
  });

  const statusMutation = useMutation({
    mutationFn: async (action: { tab: Tab; id: string; op: "pause" | "resume" | "cancel" }) => {
      if (action.tab === "INCOME") {
        if (action.op === "pause") return veloraApiClient.pauseRecurringIncome(action.id);
        if (action.op === "resume") return veloraApiClient.resumeRecurringIncome(action.id);
        return veloraApiClient.cancelRecurringIncome(action.id);
      }
      if (action.op === "pause") return veloraApiClient.pauseRecurringExpense(action.id);
      if (action.op === "resume") return veloraApiClient.resumeRecurringExpense(action.id);
      return veloraApiClient.cancelRecurringExpense(action.id);
    },
    onSuccess: async () => {
      setApiError(null);
      await invalidate();
    },
    onError: (err) => {
      setApiError(err instanceof VeloraApiError ? err.message : "Unable to update status.");
    },
  });

  const processDueMutation = useMutation({
    mutationFn: () => veloraApiClient.processDueRecurring(),
    onSuccess: async (res) => {
      setApiError(null);
      setFeedback(
        res.generatedCount > 0
          ? `Recorded ${res.generatedCount} due entry(s).`
          : "All schedules are up to date."
      );
      await invalidate();
    },
    onError: (err) => {
      setApiError(err instanceof VeloraApiError ? err.message : "Unable to check due schedules.");
    },
  });

  const confirmCancel = (tab: Tab, id: string, title: string) => {
    Alert.alert(
      "Cancel schedule?",
      `Cancel "${title}"? It will be removed from this screen and past transactions remain intact.`,
      [
      { text: "Keep", style: "cancel" },
      {
        text: "Cancel schedule",
        style: "destructive",
        onPress: () => statusMutation.mutate({ tab, id, op: "cancel" }),
      },
    ]);
  };

  const incomeList = (incomeQuery.data ?? []).filter((item) => item.status !== "CANCELLED");
  const emiList = (expenseQuery.data ?? []).filter(
    (e) => e.kind === "EMI" && e.status !== "CANCELLED"
  );
  const subList = (expenseQuery.data ?? []).filter(
    (e) => e.kind === "SUBSCRIPTION" && e.status !== "CANCELLED"
  );
  const upcoming = upcomingQuery.data;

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
          <ScreenHeader
            title="Recurring"
            rightLabel="Sync"
            onRightPress={() => processDueMutation.mutate()}
          />

          <View className="rounded-lg border border-velora-terracotta/30 bg-velora-terracotta-soft px-3.5 py-2.5 dark:bg-velora-dk-terracotta-soft">
            <Text className="text-[11px] leading-4 text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
              Expected entries only — Velora is not connected to your bank. Edit or delete
              generated transactions if actual payments differ.
            </Text>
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

          {upcoming &&
            (upcoming.upcomingIncome.length > 0 || upcoming.upcomingExpenses.length > 0) && (
              <View className="gap-1.5 border-y border-velora-border py-4 dark:border-velora-dk-border">
                <Text className="pb-1 text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
                  Upcoming · 30 days
                </Text>
                {upcoming.upcomingIncome.map((item) => (
                  <View
                    key={`${item.scheduleId}-${item.expectedDate}`}
                    className="flex-row items-center justify-between py-1"
                  >
                    <Text className="text-xs text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                      {item.name} · {formatShortDate(item.expectedDate)}
                    </Text>
                    <Text
                      style={{ fontVariant: ["tabular-nums"] }}
                      className="text-xs font-medium text-velora-positive dark:text-velora-dk-positive"
                    >
                      +{formatCurrencyAmount(item.amount, currency)}
                    </Text>
                  </View>
                ))}
                {upcoming.upcomingExpenses.map((item) => (
                  <View
                    key={`${item.scheduleId}-${item.expectedDate}`}
                    className="flex-row items-center justify-between py-1"
                  >
                    <Text className="text-xs text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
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
            )}

          <View className="flex-row rounded-lg bg-velora-subtle p-1 dark:bg-velora-dk-subtle">
            {(
              [
                { id: "INCOME", label: "Income" },
                { id: "EMI", label: "EMIs" },
                { id: "SUBSCRIPTION", label: "Subs" },
              ] as const
            ).map((tab) => (
              <Pressable
                key={tab.id}
                onPress={() => {
                  setActiveTab(tab.id);
                  resetForm(tab.id);
                }}
                className={`flex-1 items-center rounded-md py-2 ${
                  activeTab === tab.id ? "bg-velora-surface dark:bg-velora-dk-surface" : ""
                }`}
              >
                <Text
                  className={`text-xs font-medium ${
                    activeTab === tab.id
                      ? "text-velora-ink dark:text-velora-dk-ink"
                      : "text-velora-ink-muted dark:text-velora-dk-ink-muted"
                  }`}
                >
                  {tab.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <View className="gap-3.5 rounded-xl border border-velora-border bg-velora-surface p-5 dark:border-velora-dk-border dark:bg-velora-dk-surface">
            <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
              Add {activeTab === "INCOME" ? "recurring income" : activeTab === "EMI" ? "EMI" : "subscription"}
            </Text>

            <FormInput
              label="Name"
              placeholder={
                activeTab === "INCOME"
                  ? "Monthly Salary"
                  : activeTab === "EMI"
                    ? "Education Loan EMI"
                    : "Netflix"
              }
              value={name}
              onChangeText={setName}
              error={fieldErrors.name}
            />
            {activeTab !== "INCOME" && (
              <FormInput
                label={activeTab === "EMI" ? "Lender (optional)" : "Merchant (optional)"}
                value={merchantOrLender}
                onChangeText={setMerchantOrLender}
              />
            )}
            <FormInput
              label={`Amount (${currency})`}
              keyboardType="decimal-pad"
              placeholder="40000.00"
              value={amount}
              onChangeText={setAmount}
              error={fieldErrors.amount || fieldErrors.expectedAmount}
            />
            <View className="flex-row gap-2.5">
              <View className="flex-1">
                <FormInput
                  label="Day (1–31)"
                  keyboardType="number-pad"
                  value={expectedDay}
                  onChangeText={setExpectedDay}
                  error={fieldErrors.expectedDayOfMonth}
                />
              </View>
              <View className="flex-1">
                <FormInput
                  label="Start (YYYY-MM-DD)"
                  value={startDate}
                  onChangeText={setStartDate}
                  error={fieldErrors.startDate}
                />
              </View>
            </View>

            {activeTab === "SUBSCRIPTION" && (
              <View className="gap-2">
                <View className="flex-row gap-2">
                  {(["MONTHLY", "YEARLY"] as const).map((f) => (
                    <Pressable
                      key={f}
                      onPress={() => setFrequency(f)}
                      className={`flex-1 items-center rounded-lg border py-2 ${
                        frequency === f
                          ? "border-velora-sage bg-velora-sage-soft dark:border-velora-dk-sage dark:bg-velora-dk-sage-soft"
                          : "border-velora-border dark:border-velora-dk-border"
                      }`}
                    >
                      <Text className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink">
                        {f === "MONTHLY" ? "Monthly" : "Yearly"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                {frequency === "YEARLY" && (
                  <View className="flex-row flex-wrap gap-1.5">
                    {MONTH_OPTIONS.map((m) => (
                      <Pressable
                        key={m.value}
                        onPress={() => setBillingMonth(m.value)}
                        className={`rounded-md border px-2.5 py-1 ${
                          billingMonth === m.value
                            ? "border-velora-sage bg-velora-sage-soft dark:border-velora-dk-sage dark:bg-velora-dk-sage-soft"
                            : "border-velora-border dark:border-velora-dk-border"
                        }`}
                      >
                        <Text className="text-[11px] text-velora-ink dark:text-velora-dk-ink">
                          {m.label.slice(0, 3)}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            )}

            {activeTab === "EMI" && (
              <FormInput
                label="Total installments (optional)"
                keyboardType="number-pad"
                placeholder="24"
                value={totalInstallments}
                onChangeText={setTotalInstallments}
              />
            )}

            <View className="gap-1.5">
              <Text className="text-xs font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                Category
              </Text>
              <View className="flex-row flex-wrap gap-1.5">
                {availableCategories.map((c) => {
                  const selected = (categoryId || availableCategories[0]?.id) === c.id;
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => setCategoryId(c.id)}
                      className={`rounded-lg border px-2.5 py-1.5 ${
                        selected
                          ? "border-velora-sage bg-velora-sage-soft dark:border-velora-dk-sage dark:bg-velora-dk-sage-soft"
                          : "border-velora-border dark:border-velora-dk-border"
                      }`}
                    >
                      <Text className="text-[11px] text-velora-ink dark:text-velora-dk-ink">
                        {c.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="gap-1.5">
              <Text className="text-xs font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                Payment method
              </Text>
              <View className="flex-row flex-wrap gap-1.5">
                {PAYMENT_METHODS.map((m) => (
                  <Pressable
                    key={m.value}
                    onPress={() => setPaymentMethod(m.value)}
                    className={`rounded-lg border px-2.5 py-1.5 ${
                      paymentMethod === m.value
                        ? "border-velora-sage bg-velora-sage-soft dark:border-velora-dk-sage dark:bg-velora-dk-sage-soft"
                        : "border-velora-border dark:border-velora-dk-border"
                    }`}
                  >
                    <Text className="text-[11px] text-velora-ink dark:text-velora-dk-ink">
                      {m.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <PrimaryButton
              label={saveMutation.isPending ? "Saving..." : "Save schedule"}
              loading={saveMutation.isPending}
              onPress={() => saveMutation.mutate()}
            />
          </View>

          <View className="gap-2 border-t border-velora-border pt-4 dark:border-velora-dk-border">
            <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
              {activeTab === "INCOME"
                ? "Income schedules"
                : activeTab === "EMI"
                  ? "EMI schedules"
                  : "Subscriptions"}
            </Text>

            <View className="divide-y divide-velora-border border-y border-velora-border dark:divide-velora-dk-border dark:border-velora-dk-border">
              {activeTab === "INCOME"
                ? incomeList.map((item) => (
                    <View key={item.id} className="gap-1.5 py-3.5">
                      <View className="flex-row items-center justify-between">
                        <Text className="text-sm font-medium text-velora-ink dark:text-velora-dk-ink">
                          {item.name}
                        </Text>
                        <Text
                          style={{ fontVariant: ["tabular-nums"] }}
                          className="text-sm font-medium text-velora-positive dark:text-velora-dk-positive"
                        >
                          +{formatCurrencyAmount(item.expectedAmount, currency)}
                        </Text>
                      </View>
                      <Text className="text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted">
                        {formatOrdinalDay(item.expectedDayOfMonth)} monthly · {item.status}
                      </Text>
                      {item.status !== "CANCELLED" && (
                        <View className="flex-row gap-4 pt-1">
                          <Pressable
                            onPress={() =>
                              statusMutation.mutate({
                                tab: "INCOME",
                                id: item.id,
                                op: item.status === "ACTIVE" ? "pause" : "resume",
                              })
                            }
                          >
                            <Text className="text-xs font-medium text-velora-sage dark:text-velora-dk-sage">
                              {item.status === "ACTIVE" ? "Pause" : "Resume"}
                            </Text>
                          </Pressable>
                          <Pressable onPress={() => confirmCancel("INCOME", item.id, item.name)}>
                            <Text className="text-xs font-medium text-velora-danger dark:text-velora-dk-danger">
                              Cancel
                            </Text>
                          </Pressable>
                        </View>
                      )}
                    </View>
                  ))
                : (activeTab === "EMI" ? emiList : subList).map((item) => (
                    <View key={item.id} className="gap-1.5 py-3.5">
                      <View className="flex-row items-center justify-between">
                        <Text className="text-sm font-medium text-velora-ink dark:text-velora-dk-ink">
                          {item.name}
                        </Text>
                        <Text
                          style={{ fontVariant: ["tabular-nums"] }}
                          className="text-sm font-medium text-velora-ink dark:text-velora-dk-ink"
                        >
                          −{formatCurrencyAmount(item.amount, currency)}
                        </Text>
                      </View>
                      <Text className="text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted">
                        {item.frequency} · {formatOrdinalDay(item.expectedDayOfMonth)} ·{" "}
                        {item.status}
                        {item.totalInstallments
                          ? ` · ${item.generatedCount}/${item.totalInstallments}`
                          : ""}
                      </Text>
                      {item.status !== "CANCELLED" && (
                        <View className="flex-row gap-4 pt-1">
                          <Pressable
                            onPress={() =>
                              statusMutation.mutate({
                                tab: item.kind,
                                id: item.id,
                                op: item.status === "ACTIVE" ? "pause" : "resume",
                              })
                            }
                          >
                            <Text className="text-xs font-medium text-velora-sage dark:text-velora-dk-sage">
                              {item.status === "ACTIVE" ? "Pause" : "Resume"}
                            </Text>
                          </Pressable>
                          <Pressable onPress={() => confirmCancel(item.kind, item.id, item.name)}>
                            <Text className="text-xs font-medium text-velora-danger dark:text-velora-dk-danger">
                              Cancel
                            </Text>
                          </Pressable>
                        </View>
                      )}
                    </View>
                  ))}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
