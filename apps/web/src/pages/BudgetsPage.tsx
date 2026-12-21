import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { VeloraApiError } from "@velora/api-client";
import type { CategoryBudgetProgress } from "@velora/shared-types";
import {
  formatCurrencyAmount,
  formatYearMonth,
  getCurrentYearMonth,
} from "@velora/shared-utils";
import {
  extractFieldErrors,
  upsertCategoryBudgetSchema,
  upsertMonthlyBudgetSchema,
} from "@velora/validation";
import { BudgetProgressBar } from "../components/finance/BudgetProgressBar";
import { ConfirmDeleteModal } from "../components/finance/ConfirmDeleteModal";
import { MonthSelector } from "../components/finance/MonthSelector";
import { AppShell } from "../components/layout/AppShell";
import { AlertBanner } from "../components/ui/AlertBanner";
import { Button } from "../components/ui/Button";
import { FormField } from "../components/ui/FormField";
import { veloraApiClient } from "../lib/api";
import { useAuth } from "../lib/auth";

export function BudgetsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fallbackCurrency = user?.preferences.preferredCurrency ?? "INR";

  const [yearMonth, setYearMonth] = useState(getCurrentYearMonth());
  const [monthlyInput, setMonthlyInput] = useState("");
  const [monthlyEnabled, setMonthlyEnabled] = useState(true);
  const [monthlyErrors, setMonthlyErrors] = useState<Record<string, string>>({});

  const [catId, setCatId] = useState("");
  const [catAmount, setCatAmount] = useState("");
  const [catErrors, setCatErrors] = useState<Record<string, string>>({});
  const [deletingCatBudget, setDeletingCatBudget] = useState<CategoryBudgetProgress | null>(null);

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
      setMonthlyEnabled(data.enabled);
    } else {
      setMonthlyInput("");
      setMonthlyEnabled(true);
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
        enabled: monthlyEnabled,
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
      setFeedback(`Monthly budget saved for ${formatYearMonth(yearMonth)}.`);
      await invalidate();
    },
    onError: (err) => {
      if (err instanceof Error && err.message === "VALIDATION") return;
      setApiError(err instanceof VeloraApiError ? err.message : "Unable to save monthly budget.");
    },
  });

  const saveCategoryBudgetMutation = useMutation({
    mutationFn: () => {
      const selectedCat = catId || categoriesQuery.data?.[0]?.id || "";
      const parsed = upsertCategoryBudgetSchema.safeParse({
        yearMonth,
        categoryId: selectedCat,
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

  const deleteCatBudgetMutation = useMutation({
    mutationFn: (id: string) => veloraApiClient.deleteCategoryBudget(id),
    onSuccess: async () => {
      setDeletingCatBudget(null);
      setApiError(null);
      setFeedback("Category limit removed.");
      await invalidate();
    },
    onError: (err) => {
      setDeletingCatBudget(null);
      setApiError(err instanceof VeloraApiError ? err.message : "Unable to delete category budget.");
    },
  });

  const monthly = monthlyQuery.data;
  const currency = monthly?.preferredCurrency ?? fallbackCurrency;
  const expenseCategories = categoriesQuery.data ?? [];
  const catBudgets = catBudgetsQuery.data ?? [];
  const history = historyQuery.data ?? [];

  const statusTone = (status: string) =>
    status === "EXCEEDED"
      ? "text-danger"
      : status === "WARNING"
        ? "text-terracotta"
        : "text-ink-secondary";

  return (
    <AppShell>
      <div className="space-y-10">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl font-medium tracking-[-0.02em] text-ink">Budgets</h1>
            <p className="text-xs text-ink-muted">
              Optional monthly and category limits. Updating one month leaves past months intact.
            </p>
          </div>
          <MonthSelector yearMonth={yearMonth} onChange={setYearMonth} />
        </header>

        {feedback && <AlertBanner variant="success" message={feedback} />}
        {apiError && <AlertBanner variant="error" message={apiError} />}

        {/* Overall Monthly Budget */}
        <section className="rounded-xl border border-hairline bg-surface p-6 space-y-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
                Overall budget · {formatYearMonth(yearMonth)}
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Measured against actual expense transactions this month.
              </p>
            </div>
            {monthly?.configured && monthly.enabled && (
              <span className={`text-xs font-medium tabular-nums ${statusTone(monthly.status)}`}>
                {monthly.utilizationPercent}% used
                {monthly.status === "EXCEEDED"
                  ? " · Exceeded"
                  : monthly.status === "WARNING"
                    ? " · Near limit"
                    : ""}
              </span>
            )}
          </div>

          {monthly?.configured && monthly.enabled ? (
            <div className="space-y-5">
              <BudgetProgressBar
                utilizationPercent={monthly.utilizationPercent}
                status={monthly.status}
                label="Monthly budget progress"
              />
              <dl className="grid grid-cols-3 gap-6 border-t border-hairline pt-4">
                <div>
                  <dt className="text-[11px] text-ink-muted">Limit</dt>
                  <dd className="mt-1 text-base font-medium tabular-nums text-ink">
                    {formatCurrencyAmount(monthly.budgetAmount, currency)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-ink-muted">Spent</dt>
                  <dd className="mt-1 text-base font-medium tabular-nums text-ink">
                    {formatCurrencyAmount(monthly.spentAmount, currency)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-ink-muted">
                    {monthly.status === "EXCEEDED" && monthly.exceededAmount !== "0.00"
                      ? "Exceeded by"
                      : "Remaining"}
                  </dt>
                  <dd className={`mt-1 text-base font-medium tabular-nums ${statusTone(monthly.status)}`}>
                    {monthly.status === "EXCEEDED" && monthly.exceededAmount !== "0.00"
                      ? formatCurrencyAmount(monthly.exceededAmount, currency)
                      : formatCurrencyAmount(monthly.remainingAmount, currency)}
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <p className="text-xs text-ink-muted">
              {monthly?.configured && !monthly.enabled
                ? `Budget is disabled for ${formatYearMonth(yearMonth)}. Spent so far: ${formatCurrencyAmount(monthly.spentAmount, currency)}.`
                : `No overall budget set for ${formatYearMonth(yearMonth)}. Spent so far: ${formatCurrencyAmount(monthly?.spentAmount ?? "0.00", currency)}.`}
            </p>
          )}

          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              setFeedback(null);
              saveMonthlyMutation.mutate();
            }}
            noValidate
            className="flex flex-col gap-3 border-t border-hairline pt-5 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <FormField
                label={`Monthly limit (${currency})`}
                name="monthlyBudget"
                inputMode="decimal"
                placeholder="25000.00"
                value={monthlyInput}
                onChange={(e) => setMonthlyInput(e.target.value)}
                error={monthlyErrors.budgetAmount}
                className="tabular-nums"
              />
            </div>

            <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-hairline-strong bg-canvas px-3 text-xs font-medium text-ink-secondary">
              <input
                type="checkbox"
                checked={monthlyEnabled}
                onChange={(e) => setMonthlyEnabled(e.target.checked)}
                className="rounded border-hairline-strong accent-sage"
              />
              Enabled
            </label>

            <Button type="submit" isLoading={saveMonthlyMutation.isPending} className="shrink-0">
              {saveMonthlyMutation.isPending ? "Saving..." : "Save budget"}
            </Button>
          </form>
        </section>

        {/* Category-wise Budgets */}
        <section className="space-y-5 border-t border-hairline pt-8">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
              Category limits · {formatYearMonth(yearMonth)}
            </h2>
            <p className="text-xs text-ink-muted">
              Optional spending caps for individual expense categories.
            </p>
          </div>

          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              setFeedback(null);
              saveCategoryBudgetMutation.mutate();
            }}
            noValidate
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1 space-y-1.5">
              <label
                htmlFor="budget-category"
                className="block text-xs font-medium text-ink-secondary"
              >
                Expense category
              </label>
              <select
                id="budget-category"
                value={catId || expenseCategories[0]?.id || ""}
                onChange={(e) => setCatId(e.target.value)}
                className="velora-select w-full"
              >
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:w-48">
              <FormField
                label={`Limit (${currency})`}
                name="categoryBudgetAmount"
                inputMode="decimal"
                placeholder="5000.00"
                value={catAmount}
                onChange={(e) => setCatAmount(e.target.value)}
                error={catErrors.budgetAmount}
                className="tabular-nums"
              />
            </div>

            <Button
              type="submit"
              variant="secondary"
              isLoading={saveCategoryBudgetMutation.isPending}
              className="shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Save limit
            </Button>
          </form>

          {catBudgets.length === 0 ? (
            <p className="border-t border-dashed border-hairline pt-6 text-xs text-ink-muted">
              No category budgets configured for {formatYearMonth(yearMonth)}.
            </p>
          ) : (
            <ul className="divide-y divide-hairline border-y border-hairline">
              {catBudgets.map((cb) => (
                <li key={cb.id} className="space-y-2.5 py-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">{cb.categoryName}</p>
                      <p className="text-xs tabular-nums text-ink-muted">
                        {formatCurrencyAmount(cb.spentAmount, currency)} of{" "}
                        {formatCurrencyAmount(cb.budgetAmount, currency)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`text-xs font-medium tabular-nums ${statusTone(cb.status)}`}>
                        {cb.utilizationPercent}%
                      </span>
                      <button
                        type="button"
                        onClick={() => setDeletingCatBudget(cb)}
                        aria-label={`Delete ${cb.categoryName} budget`}
                        className="rounded-md p-1.5 text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <BudgetProgressBar
                    utilizationPercent={cb.utilizationPercent}
                    status={cb.status}
                    label={`${cb.categoryName} budget progress`}
                    compact
                  />
                  <p className={`text-[11px] tabular-nums ${statusTone(cb.status)}`}>
                    {cb.status === "EXCEEDED" && cb.exceededAmount !== "0.00"
                      ? `Exceeded by ${formatCurrencyAmount(cb.exceededAmount, currency)}`
                      : `${formatCurrencyAmount(cb.remainingAmount, currency)} remaining`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Budget History */}
        {history.length > 0 && (
          <section className="space-y-3 border-t border-hairline pt-8">
            <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">Budget history</h2>
            <ul className="divide-y divide-hairline border-y border-hairline">
              {history.map((item) => (
                <li
                  key={item.yearMonth}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => setYearMonth(item.yearMonth)}
                    className="font-medium text-sage hover:underline"
                  >
                    {formatYearMonth(item.yearMonth)}
                  </button>
                  <span className="tabular-nums text-ink-secondary">
                    Spent {formatCurrencyAmount(item.spentAmount, currency)} /{" "}
                    {item.enabled ? formatCurrencyAmount(item.budgetAmount, currency) : "Disabled"}
                  </span>
                  <span className={`font-medium tabular-nums ${statusTone(item.status)}`}>
                    {item.enabled ? `${item.utilizationPercent}%` : "Disabled"}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <ConfirmDeleteModal
        open={Boolean(deletingCatBudget)}
        title="Remove category budget?"
        description={
          deletingCatBudget
            ? `Remove the spending limit for "${deletingCatBudget.categoryName}" in ${formatYearMonth(yearMonth)}? Your transactions remain intact.`
            : ""
        }
        isDeleting={deleteCatBudgetMutation.isPending}
        onCancel={() => setDeletingCatBudget(null)}
        onConfirm={() => {
          if (deletingCatBudget) deleteCatBudgetMutation.mutate(deletingCatBudget.id);
        }}
      />
    </AppShell>
  );
}
