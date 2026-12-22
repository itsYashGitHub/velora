import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pause, Pencil, Play, Plus, RefreshCw, XCircle } from "lucide-react";
import { VeloraApiError } from "@velora/api-client";
import type {
  PaymentMethod,
  RecurrenceFrequency,
  RecurringExpenseKind,
  RecurringExpenseSchedule,
  RecurringIncomeSchedule,
} from "@velora/shared-types";
import {
  MONTH_OPTIONS,
  PAYMENT_METHODS,
  formatCurrencyAmount,
  formatOrdinalDay,
  formatShortDate,
  getPaymentMethodLabel,
  getRecurringSourceLabel,
  getTodayIsoDate,
} from "@velora/shared-utils";
import {
  createRecurringExpenseSchema,
  createRecurringIncomeSchema,
  extractFieldErrors,
} from "@velora/validation";
import { ConfirmDeleteModal } from "../components/finance/ConfirmDeleteModal";
import { AppShell } from "../components/layout/AppShell";
import { AlertBanner } from "../components/ui/AlertBanner";
import { Button } from "../components/ui/Button";
import { FormField } from "../components/ui/FormField";
import { veloraApiClient } from "../lib/api";
import { useAuth } from "../lib/auth";

type Tab = "INCOME" | "EMI" | "SUBSCRIPTION";

export function RecurringPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const currency = user?.preferences.preferredCurrency ?? "INR";

  const [activeTab, setActiveTab] = useState<Tab>("INCOME");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [editingIncome, setEditingIncome] = useState<RecurringIncomeSchedule | null>(null);
  const [editingExpense, setEditingExpense] = useState<RecurringExpenseSchedule | null>(null);
  const [cancelTarget, setCancelTarget] = useState<{
    tab: Tab;
    id: string;
    name: string;
  } | null>(null);

  const [name, setName] = useState("");
  const [merchantOrLender, setMerchantOrLender] = useState("");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [expectedDay, setExpectedDay] = useState("1");
  const [frequency, setFrequency] = useState<RecurrenceFrequency>("MONTHLY");
  const [billingMonth, setBillingMonth] = useState("1");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("BANK_TRANSFER");
  const [startDate, setStartDate] = useState(getTodayIsoDate());
  const [endDate, setEndDate] = useState("");
  const [totalInstallments, setTotalInstallments] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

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
    const all = categoriesQuery.data ?? [];
    const expectedType = activeTab === "INCOME" ? "INCOME" : "EXPENSE";
    return all.filter((c) => c.type === expectedType);
  }, [categoriesQuery.data, activeTab]);

  const invalidateAll = async () => {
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

  const resetForm = (nextTab: Tab = activeTab) => {
    setEditingIncome(null);
    setEditingExpense(null);
    setName("");
    setMerchantOrLender("");
    setAmount("");
    setCategoryId("");
    setExpectedDay("1");
    setFrequency("MONTHLY");
    setBillingMonth("1");
    setPaymentMethod(nextTab === "INCOME" ? "BANK_TRANSFER" : "UPI");
    setStartDate(getTodayIsoDate());
    setEndDate("");
    setTotalInstallments("");
    setFieldErrors({});
  };

  const saveIncomeMutation = useMutation({
    mutationFn: async () => {
      const parsed = createRecurringIncomeSchema.safeParse({
        name,
        expectedAmount: amount,
        categoryId: categoryId || availableCategories[0]?.id || "",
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
      if (editingIncome) {
        return veloraApiClient.updateRecurringIncome(editingIncome.id, {
          ...parsed.data,
          clearEndDate: !endDate.trim(),
        });
      }
      return veloraApiClient.createRecurringIncome(parsed.data);
    },
    onSuccess: async () => {
      setApiError(null);
      setFeedback(
        editingIncome
          ? "Recurring income updated for future occurrences."
          : "Recurring income schedule saved."
      );
      resetForm("INCOME");
      await invalidateAll();
    },
    onError: (err) => {
      if (err instanceof Error && err.message === "VALIDATION") return;
      setApiError(err instanceof VeloraApiError ? err.message : "Unable to save recurring income.");
    },
  });

  const saveExpenseMutation = useMutation({
    mutationFn: async () => {
      const kind: RecurringExpenseKind = activeTab === "EMI" ? "EMI" : "SUBSCRIPTION";
      const effFrequency: RecurrenceFrequency = kind === "EMI" ? "MONTHLY" : frequency;
      const parsed = createRecurringExpenseSchema.safeParse({
        kind,
        name,
        merchantOrLender: merchantOrLender.trim() || undefined,
        amount,
        categoryId: categoryId || availableCategories[0]?.id || "",
        frequency: effFrequency,
        expectedDayOfMonth: expectedDay,
        billingMonth: effFrequency === "YEARLY" ? billingMonth : undefined,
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
      if (editingExpense) {
        return veloraApiClient.updateRecurringExpense(editingExpense.id, {
          name: parsed.data.name,
          merchantOrLender: merchantOrLender.trim(),
          amount: parsed.data.amount,
          categoryId: parsed.data.categoryId,
          frequency: parsed.data.frequency,
          expectedDayOfMonth: parsed.data.expectedDayOfMonth,
          billingMonth: parsed.data.billingMonth,
          paymentMethod: parsed.data.paymentMethod,
          startDate: parsed.data.startDate,
          endDate: parsed.data.endDate,
          clearEndDate: !endDate.trim(),
          totalInstallments: parsed.data.totalInstallments,
          clearTotalInstallments: kind === "EMI" && !totalInstallments.trim(),
        });
      }
      return veloraApiClient.createRecurringExpense(parsed.data);
    },
    onSuccess: async () => {
      setApiError(null);
      setFeedback(
        editingExpense
          ? "Schedule updated for future occurrences."
          : `${activeTab === "EMI" ? "EMI" : "Subscription"} schedule saved.`
      );
      resetForm(activeTab);
      await invalidateAll();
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
    onSuccess: async (_, vars) => {
      setCancelTarget(null);
      setApiError(null);
      setFeedback(`Schedule ${vars.op === "cancel" ? "cancelled" : vars.op === "pause" ? "paused" : "resumed"}.`);
      await invalidateAll();
    },
    onError: (err) => {
      setCancelTarget(null);
      setApiError(err instanceof VeloraApiError ? err.message : "Unable to update schedule status.");
    },
  });

  const processDueMutation = useMutation({
    mutationFn: () => veloraApiClient.processDueRecurring(),
    onSuccess: async (res) => {
      setApiError(null);
      setFeedback(
        res.generatedCount > 0
          ? `Recorded ${res.generatedCount} due recurring transaction(s).`
          : "All due schedules are up to date."
      );
      await invalidateAll();
    },
    onError: (err) => {
      setApiError(err instanceof VeloraApiError ? err.message : "Unable to check due schedules.");
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setApiError(null);
    if (activeTab === "INCOME") saveIncomeMutation.mutate();
    else saveExpenseMutation.mutate();
  };

  const startEditIncome = (item: RecurringIncomeSchedule) => {
    setActiveTab("INCOME");
    setEditingIncome(item);
    setEditingExpense(null);
    setName(item.name);
    setAmount(item.expectedAmount);
    setCategoryId(item.categoryId);
    setExpectedDay(String(item.expectedDayOfMonth));
    setPaymentMethod(item.paymentMethod);
    setStartDate(item.startDate);
    setEndDate(item.endDate ?? "");
    setFieldErrors({});
  };

  const startEditExpense = (item: RecurringExpenseSchedule) => {
    setActiveTab(item.kind);
    setEditingExpense(item);
    setEditingIncome(null);
    setName(item.name);
    setMerchantOrLender(item.merchantOrLender ?? "");
    setAmount(item.amount);
    setCategoryId(item.categoryId);
    setFrequency(item.frequency);
    setExpectedDay(String(item.expectedDayOfMonth));
    setBillingMonth(String(item.billingMonth ?? 1));
    setPaymentMethod(item.paymentMethod);
    setStartDate(item.startDate);
    setEndDate(item.endDate ?? "");
    setTotalInstallments(item.totalInstallments ? String(item.totalInstallments) : "");
    setFieldErrors({});
  };

  const emiList = (expenseQuery.data ?? []).filter(
    (e) => e.kind === "EMI" && e.status !== "CANCELLED"
  );
  const subList = (expenseQuery.data ?? []).filter(
    (e) => e.kind === "SUBSCRIPTION" && e.status !== "CANCELLED"
  );
  const incomeList = (incomeQuery.data ?? []).filter((item) => item.status !== "CANCELLED");
  const upcoming = upcomingQuery.data;
  const isSaving = saveIncomeMutation.isPending || saveExpenseMutation.isPending;

  const statusTone = (status: string) =>
    status === "ACTIVE"
      ? "bg-sage-soft text-sage"
      : status === "PAUSED"
        ? "bg-terracotta-soft text-terracotta"
        : "bg-subtle text-ink-muted";

  return (
    <AppShell>
      <div className="space-y-10">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl font-medium tracking-[-0.02em] text-ink">
              Recurring schedules
            </h1>
            <p className="text-xs text-ink-muted">
              Optional schedules for regular income, EMIs, and subscriptions. Duplicates are
              prevented automatically.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            isLoading={processDueMutation.isPending}
            onClick={() => processDueMutation.mutate()}
            className="h-9 shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Check due now
          </Button>
        </header>

        <AlertBanner
          variant="info"
          message={
            upcoming?.disclaimer ??
            "Recurring entries represent expected income credits and expected expense debits scheduled in Velora. Velora is not connected to your bank account — edit or delete generated transactions if actual amounts differ."
          }
        />

        {feedback && <AlertBanner variant="success" message={feedback} />}
        {apiError && <AlertBanner variant="error" message={apiError} />}

        {/* Upcoming 30-day preview */}
        {upcoming && (upcoming.upcomingIncome.length > 0 || upcoming.upcomingExpenses.length > 0) && (
          <section className="grid gap-10 border-t border-hairline pt-8 lg:grid-cols-2">
            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
                  Upcoming income · 30 days
                </h2>
                <span className="text-xs font-medium tabular-nums text-positive">
                  {formatCurrencyAmount(upcoming.totalUpcomingIncome, currency)}
                </span>
              </div>
              {upcoming.upcomingIncome.length === 0 ? (
                <p className="text-xs text-ink-muted">No expected income due.</p>
              ) : (
                <ul className="divide-y divide-hairline border-t border-hairline">
                  {upcoming.upcomingIncome.map((item) => (
                    <li
                      key={`${item.scheduleId}-${item.expectedDate}`}
                      className="flex items-center justify-between py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-medium text-ink">{item.name}</p>
                        <p className="text-[11px] text-ink-muted">
                          Expected {formatShortDate(item.expectedDate)} · {item.categoryName}
                        </p>
                      </div>
                      <span className="font-medium tabular-nums text-positive">
                        +{formatCurrencyAmount(item.amount, currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
                  Upcoming payments · 30 days
                </h2>
                <span className="text-xs font-medium tabular-nums text-ink">
                  {formatCurrencyAmount(upcoming.totalUpcomingExpenses, currency)}
                </span>
              </div>
              {upcoming.upcomingExpenses.length === 0 ? (
                <p className="text-xs text-ink-muted">No EMIs or subscriptions due.</p>
              ) : (
                <ul className="divide-y divide-hairline border-t border-hairline">
                  {upcoming.upcomingExpenses.map((item) => (
                    <li
                      key={`${item.scheduleId}-${item.expectedDate}`}
                      className="flex items-center justify-between py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-medium text-ink">{item.name}</p>
                        <p className="text-[11px] text-ink-muted">
                          {getRecurringSourceLabel(item.sourceType)} ·{" "}
                          {formatShortDate(item.expectedDate)}
                        </p>
                      </div>
                      <span className="font-medium tabular-nums text-ink">
                        −{formatCurrencyAmount(item.amount, currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        {/* Tab switcher + Form */}
        <section className="space-y-6 border-t border-hairline pt-8">
          <div className="flex gap-6 border-b border-hairline">
            {(
              [
                { id: "INCOME", label: "Income" },
                { id: "EMI", label: "EMIs" },
                { id: "SUBSCRIPTION", label: "Subscriptions" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  resetForm(tab.id);
                  setApiError(null);
                  setFeedback(null);
                }}
                className={`relative pb-3 text-sm transition-colors ${
                  activeTab === tab.id
                    ? "font-medium text-ink after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[1.5px] after:bg-sage"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="rounded-xl border border-hairline bg-surface p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
                {editingIncome || editingExpense
                  ? `Edit ${activeTab === "INCOME" ? "recurring income" : activeTab === "EMI" ? "EMI" : "subscription"}`
                  : `Add ${activeTab === "INCOME" ? "recurring income" : activeTab === "EMI" ? "EMI" : "subscription"}`}
              </h2>
              {(editingIncome || editingExpense) && (
                <button
                  type="button"
                  onClick={() => resetForm(activeTab)}
                  className="text-xs font-medium text-sage hover:underline"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <FormField
                  label={
                    activeTab === "INCOME"
                      ? "Income source name"
                      : activeTab === "EMI"
                        ? "EMI name"
                        : "Subscription name"
                  }
                  name="scheduleName"
                  placeholder={
                    activeTab === "INCOME"
                      ? "Monthly Salary"
                      : activeTab === "EMI"
                        ? "Education Loan EMI"
                        : "Netflix"
                  }
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  error={fieldErrors.name}
                />

                {activeTab !== "INCOME" && (
                  <FormField
                    label={activeTab === "EMI" ? "Lender (optional)" : "Merchant / service (optional)"}
                    name="merchantOrLender"
                    placeholder={activeTab === "EMI" ? "HDFC Bank" : "Netflix"}
                    value={merchantOrLender}
                    onChange={(e) => setMerchantOrLender(e.target.value)}
                    error={fieldErrors.merchantOrLender}
                  />
                )}

                <FormField
                  label={`Amount (${currency})`}
                  name="scheduleAmount"
                  inputMode="decimal"
                  placeholder="40000.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  error={fieldErrors.amount || fieldErrors.expectedAmount}
                  className="tabular-nums"
                />

                <div className="space-y-1.5">
                  <label
                    htmlFor="schedule-category"
                    className="block text-xs font-medium text-ink-secondary"
                  >
                    Category
                  </label>
                  <select
                    id="schedule-category"
                    value={categoryId || availableCategories[0]?.id || ""}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="velora-select w-full"
                  >
                    {availableCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {activeTab === "SUBSCRIPTION" && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="schedule-frequency"
                      className="block text-xs font-medium text-ink-secondary"
                    >
                      Billing frequency
                    </label>
                    <select
                      id="schedule-frequency"
                      value={frequency}
                      onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}
                      className="velora-select w-full"
                    >
                      <option value="MONTHLY">Monthly</option>
                      <option value="YEARLY">Yearly</option>
                    </select>
                  </div>
                )}

                {activeTab === "SUBSCRIPTION" && frequency === "YEARLY" && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="schedule-billing-month"
                      className="block text-xs font-medium text-ink-secondary"
                    >
                      Billing month
                    </label>
                    <select
                      id="schedule-billing-month"
                      value={billingMonth}
                      onChange={(e) => setBillingMonth(e.target.value)}
                      className="velora-select w-full"
                    >
                      {MONTH_OPTIONS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <FormField
                  label={activeTab === "INCOME" ? "Expected credit day (1–31)" : "Expected debit day (1–31)"}
                  name="expectedDay"
                  type="number"
                  min={1}
                  max={31}
                  value={expectedDay}
                  onChange={(e) => setExpectedDay(e.target.value)}
                  error={fieldErrors.expectedDayOfMonth}
                  hint="31 uses the last day of shorter months."
                />

                <div className="space-y-1.5">
                  <label
                    htmlFor="schedule-method"
                    className="block text-xs font-medium text-ink-secondary"
                  >
                    Payment method
                  </label>
                  <select
                    id="schedule-method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="velora-select w-full"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <FormField
                  label="Start date"
                  name="startDate"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  error={fieldErrors.startDate}
                />

                <FormField
                  label="End date (optional)"
                  name="endDate"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  error={fieldErrors.endDate}
                />

                {activeTab === "EMI" && (
                  <FormField
                    label="Total installments (optional)"
                    name="totalInstallments"
                    type="number"
                    min={1}
                    placeholder="24"
                    value={totalInstallments}
                    onChange={(e) => setTotalInstallments(e.target.value)}
                    error={fieldErrors.totalInstallments}
                  />
                )}
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" isLoading={isSaving}>
                  <Plus className="h-3.5 w-3.5" />
                  {isSaving
                    ? "Saving..."
                    : editingIncome || editingExpense
                      ? "Save changes"
                      : "Save schedule"}
                </Button>
              </div>
            </form>
          </div>

          {/* Schedule Lists */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
              {activeTab === "INCOME"
                ? "Recurring income sources"
                : activeTab === "EMI"
                  ? "EMI schedules"
                  : "Subscriptions"}
            </h2>

            {activeTab === "INCOME" ? (
              incomeList.length === 0 ? (
                <p className="border-t border-dashed border-hairline pt-6 text-xs text-ink-muted">
                  No recurring income configured yet.
                </p>
              ) : (
                <ul className="divide-y divide-hairline border-y border-hairline">
                  {incomeList.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-ink">{item.name}</p>
                          <span className={`rounded-[4px] px-1.5 py-0.5 text-[10px] font-medium ${statusTone(item.status)}`}>
                            {item.status}
                          </span>
                        </div>
                        <p className="text-xs text-ink-muted">
                          {formatOrdinalDay(item.expectedDayOfMonth)} monthly · {item.categoryName}{" "}
                          · {getPaymentMethodLabel(item.paymentMethod)}
                          {item.nextExpectedDate
                            ? ` · Next ${formatShortDate(item.nextExpectedDate)}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-sm font-medium tabular-nums text-positive">
                          +{formatCurrencyAmount(item.expectedAmount, currency)}
                        </span>
                        {item.status !== "CANCELLED" && (
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => startEditIncome(item)}
                              aria-label={`Edit ${item.name}`}
                              className="rounded-md p-1.5 text-ink-muted hover:bg-subtle hover:text-ink"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                statusMutation.mutate({
                                  tab: "INCOME",
                                  id: item.id,
                                  op: item.status === "ACTIVE" ? "pause" : "resume",
                                })
                              }
                              aria-label={
                                item.status === "ACTIVE" ? `Pause ${item.name}` : `Resume ${item.name}`
                              }
                              className="rounded-md p-1.5 text-ink-muted hover:bg-subtle hover:text-ink"
                            >
                              {item.status === "ACTIVE" ? (
                                <Pause className="h-3.5 w-3.5" />
                              ) : (
                                <Play className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCancelTarget({ tab: "INCOME", id: item.id, name: item.name })
                              }
                              aria-label={`Cancel ${item.name}`}
                              className="rounded-md p-1.5 text-ink-muted hover:bg-danger-soft hover:text-danger"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )
            ) : (activeTab === "EMI" ? emiList : subList).length === 0 ? (
              <p className="border-t border-dashed border-hairline pt-6 text-xs text-ink-muted">
                No {activeTab === "EMI" ? "EMIs" : "subscriptions"} configured yet.
              </p>
            ) : (
              <ul className="divide-y divide-hairline border-y border-hairline">
                {(activeTab === "EMI" ? emiList : subList).map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-ink">{item.name}</p>
                        <span className={`rounded-[4px] px-1.5 py-0.5 text-[10px] font-medium ${statusTone(item.status)}`}>
                          {item.status}
                        </span>
                      </div>
                      <p className="text-xs text-ink-muted">
                        {item.frequency === "YEARLY" && item.billingMonth
                          ? `Yearly (${MONTH_OPTIONS[item.billingMonth - 1]?.label} ${formatOrdinalDay(item.expectedDayOfMonth)})`
                          : `${formatOrdinalDay(item.expectedDayOfMonth)} monthly`}{" "}
                        · {item.categoryName} · {getPaymentMethodLabel(item.paymentMethod)}
                        {item.totalInstallments
                          ? ` · ${item.generatedCount}/${item.totalInstallments} installments`
                          : ""}
                        {item.nextBillingDate
                          ? ` · Next ${formatShortDate(item.nextBillingDate)}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-sm font-medium tabular-nums text-ink">
                        −{formatCurrencyAmount(item.amount, currency)}
                      </span>
                      {item.status !== "CANCELLED" && (
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => startEditExpense(item)}
                            aria-label={`Edit ${item.name}`}
                            className="rounded-md p-1.5 text-ink-muted hover:bg-subtle hover:text-ink"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              statusMutation.mutate({
                                tab: item.kind,
                                id: item.id,
                                op: item.status === "ACTIVE" ? "pause" : "resume",
                              })
                            }
                            aria-label={
                              item.status === "ACTIVE" ? `Pause ${item.name}` : `Resume ${item.name}`
                            }
                            className="rounded-md p-1.5 text-ink-muted hover:bg-subtle hover:text-ink"
                          >
                            {item.status === "ACTIVE" ? (
                              <Pause className="h-3.5 w-3.5" />
                            ) : (
                              <Play className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setCancelTarget({ tab: item.kind, id: item.id, name: item.name })
                            }
                            aria-label={`Cancel ${item.name}`}
                            className="rounded-md p-1.5 text-ink-muted hover:bg-danger-soft hover:text-danger"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <ConfirmDeleteModal
        open={Boolean(cancelTarget)}
        title="Cancel recurring schedule?"
        description={
          cancelTarget
            ? `Cancel "${cancelTarget.name}"? It will be removed from this screen and future transactions will stop generating. Existing history remains intact.`
            : ""
        }
        confirmLabel="Cancel schedule"
        isDeleting={statusMutation.isPending}
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => {
          if (cancelTarget) {
            statusMutation.mutate({ tab: cancelTarget.tab, id: cancelTarget.id, op: "cancel" });
          }
        }}
      />
    </AppShell>
  );
}
