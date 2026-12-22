import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Pencil, Plus, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { VeloraApiError } from "@velora/api-client";
import type { Transaction } from "@velora/shared-types";
import {
  formatCurrencyAmount,
  formatShortDate,
  formatYearMonth,
  getCurrentYearMonth,
  getPaymentMethodLabel,
  getRecurringSourceLabel,
} from "@velora/shared-utils";
import { SystemStatusCard } from "../components/SystemStatusCard";
import { BudgetProgressBar } from "../components/finance/BudgetProgressBar";
import { ConfirmDeleteModal } from "../components/finance/ConfirmDeleteModal";
import { FinancialSetupCard } from "../components/finance/FinancialSetupCard";
import { SpendingDonutChart } from "../components/finance/SpendingDonutChart";
import { TransactionFormModal } from "../components/finance/TransactionFormModal";
import { AppShell } from "../components/layout/AppShell";
import { AlertBanner } from "../components/ui/AlertBanner";
import { Button } from "../components/ui/Button";
import { useAuth } from "../lib/auth";
import { veloraApiClient } from "../lib/api";

export function WelcomePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const firstName = user?.fullName.split(/\s+/)[0] ?? "there";
  const fallbackCurrency = user?.preferences.preferredCurrency ?? "INR";
  const currentMonth = getCurrentYearMonth();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => veloraApiClient.deleteTransaction(id),
    onSuccess: async () => {
      setDeletingTx(null);
      setActionError(null);
      setFeedback("Transaction deleted and tracked balance updated.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
        queryClient.invalidateQueries({ queryKey: ["balance-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["analytics"] }),
        queryClient.invalidateQueries({ queryKey: ["budgets"] }),
        queryClient.invalidateQueries({ queryKey: ["insights"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      ]);
    },
    onError: (error) => {
      setDeletingTx(null);
      setActionError(
        error instanceof VeloraApiError
          ? error.message
          : "Unable to delete this transaction right now."
      );
    },
  });

  const balanceQuery = useQuery({
    queryKey: ["balance-summary"],
    queryFn: ({ signal }) => veloraApiClient.getBalanceSummary(signal),
  });

  const configured = Boolean(balanceQuery.data?.configured);

  const recentQuery = useQuery({
    queryKey: ["transactions", "recent"],
    queryFn: ({ signal }) =>
      veloraApiClient.listTransactions(
        { page: 0, size: 6, sortBy: "transactionDate", sortDir: "desc" },
        signal
      ),
    enabled: configured,
  });

  const monthlyQuery = useQuery({
    queryKey: ["analytics", "monthly-summary", currentMonth],
    queryFn: ({ signal }) => veloraApiClient.getMonthlyAnalyticsSummary(currentMonth, signal),
    enabled: configured,
  });

  const spendingQuery = useQuery({
    queryKey: ["analytics", "category-spending", currentMonth],
    queryFn: ({ signal }) => veloraApiClient.getCategorySpending(currentMonth, signal),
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

  const summary = balanceQuery.data;
  const currency = summary?.preferredCurrency ?? fallbackCurrency;
  const recentItems = recentQuery.data?.items ?? [];
  const monthly = monthlyQuery.data;
  const budget = monthly?.budget;
  const upcoming = upcomingQuery.data;
  const insightsOverview = insightsQuery.data;

  const openAddModal = () => {
    setEditingTx(null);
    setFeedback(null);
    setIsModalOpen(true);
  };

  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setFeedback(null);
    setIsModalOpen(true);
  };

  return (
    <AppShell>
      <div className="space-y-10">
        {/* Context Header */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-muted">
              {formatYearMonth(currentMonth)}
            </p>
            <h1 className="text-2xl font-medium tracking-[-0.02em] text-ink sm:text-[28px]">
              Welcome back, {firstName}
            </h1>
          </div>

          {configured && (
            <Button onClick={openAddModal} size="sm" className="h-9 shrink-0 px-3.5">
              <Plus className="h-3.5 w-3.5" />
              Add transaction
            </Button>
          )}
        </section>

        {feedback && <AlertBanner variant="success" message={feedback} />}
        {actionError && <AlertBanner variant="error" message={actionError} />}

        {balanceQuery.isLoading ? (
          <div className="space-y-4 border-t border-hairline pt-8">
            <div className="h-3 w-28 animate-pulse rounded bg-subtle" />
            <div className="h-11 w-56 animate-pulse rounded bg-subtle" />
            <div className="h-3 w-72 animate-pulse rounded bg-subtle" />
          </div>
        ) : balanceQuery.isError ? (
          <AlertBanner
            variant="error"
            message="Unable to load your tracked balance right now. Ensure the backend is running."
          />
        ) : !configured || !summary ? (
          <FinancialSetupCard
            preferredCurrency={currency}
            onConfigured={() => setFeedback("Opening balance saved. You can now add transactions.")}
          />
        ) : (
          <>
            {/* Editorial Balance & Monthly Summary Band (no box soup) */}
            <section className="border-y border-hairline py-8">
              <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-end">
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-ink-muted">Overall tracked balance</p>
                  <p className="text-[40px] font-medium leading-none tracking-[-0.035em] tabular-nums text-ink sm:text-[46px]">
                    {formatCurrencyAmount(summary.trackedBalance, currency)}
                  </p>
                  <p className="text-xs text-ink-muted">
                    Opening balance{" "}
                    <span className="tabular-nums text-ink-secondary">
                      {formatCurrencyAmount(summary.openingBalance, currency)}
                    </span>
                    {summary.openingBalanceDate && (
                      <> · from {formatShortDate(summary.openingBalanceDate)}</>
                    )}
                    {" · "}
                    {summary.eligibleTransactionCount}{" "}
                    {summary.eligibleTransactionCount === 1 ? "entry" : "entries"}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-6 border-t border-hairline pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                  <div>
                    <p className="text-xs text-ink-muted">Income</p>
                    <p className="mt-1.5 text-xl font-medium tabular-nums tracking-[-0.02em] text-positive">
                      {formatCurrencyAmount(monthly?.totalIncome ?? summary.totalIncome, currency)}
                    </p>
                    <p className="mt-1 text-[11px] text-ink-muted">
                      {formatYearMonth(currentMonth, true)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-ink-muted">Expenses</p>
                    <p className="mt-1.5 text-xl font-medium tabular-nums tracking-[-0.02em] text-ink">
                      {formatCurrencyAmount(monthly?.totalExpenses ?? summary.totalExpenses, currency)}
                    </p>
                    <p className="mt-1 text-[11px] text-ink-muted">
                      Includes credit-card spending
                    </p>
                  </div>
                </div>
              </div>

              <p className="mt-6 max-w-2xl text-[11px] leading-relaxed text-ink-muted">
                {summary.disclaimer}
              </p>
            </section>

            {/* Budget Progress & Upcoming Recurring */}
            <section className="grid gap-10 lg:grid-cols-2">
              <div className="space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
                    Monthly budget
                  </h2>
                  <Link
                    to="/budgets"
                    className="inline-flex items-center gap-1 text-xs text-sage transition-colors hover:text-sage-strong"
                  >
                    Manage
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                {budget?.configured && budget.enabled ? (
                  <div className="rounded-xl border border-hairline bg-surface p-5 space-y-3.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs tabular-nums text-ink-secondary">
                        Spent{" "}
                        <span className="font-medium text-ink">
                          {formatCurrencyAmount(budget.spentAmount, currency)}
                        </span>{" "}
                        of {formatCurrencyAmount(budget.budgetAmount, currency)}
                      </span>
                      <span className="text-xs font-medium tabular-nums text-ink">
                        {budget.utilizationPercent}%
                      </span>
                    </div>
                    <BudgetProgressBar
                      utilizationPercent={budget.utilizationPercent}
                      status={budget.status}
                      label="Current month budget progress"
                    />
                    <p
                      className={`text-xs tabular-nums ${
                        budget.status === "EXCEEDED"
                          ? "text-danger"
                          : budget.status === "WARNING"
                            ? "text-terracotta"
                            : "text-ink-muted"
                      }`}
                    >
                      {budget.status === "EXCEEDED" && budget.exceededAmount !== "0.00"
                        ? `Exceeded by ${formatCurrencyAmount(budget.exceededAmount, currency)}`
                        : `${formatCurrencyAmount(budget.remainingAmount, currency)} remaining`}
                    </p>
                  </div>
                ) : (
                  <p className="border-t border-hairline pt-4 text-xs leading-relaxed text-ink-muted">
                    No monthly spending limit configured. Set one optionally under Budgets to
                    monitor your pace.
                  </p>
                )}
              </div>

              <div className="space-y-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
                    Upcoming · next 30 days
                  </h2>
                  <Link
                    to="/recurring"
                    className="inline-flex items-center gap-1 text-xs text-sage transition-colors hover:text-sage-strong"
                  >
                    Schedules
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                {!upcoming ||
                (upcoming.upcomingIncome.length === 0 && upcoming.upcomingExpenses.length === 0) ? (
                  <p className="border-t border-hairline pt-4 text-xs leading-relaxed text-ink-muted">
                    No recurring income, EMIs, or subscriptions due in the next 30 days.
                  </p>
                ) : (
                  <dl className="divide-y divide-hairline border-t border-hairline">
                    <div className="flex items-baseline justify-between py-3">
                      <dt className="text-xs text-ink-secondary">
                        Expected income ({upcoming.upcomingIncome.length})
                      </dt>
                      <dd className="text-sm font-medium tabular-nums text-positive">
                        +{formatCurrencyAmount(upcoming.totalUpcomingIncome, currency)}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between py-3">
                      <dt className="text-xs text-ink-secondary">
                        Expected payments ({upcoming.upcomingExpenses.length})
                      </dt>
                      <dd className="text-sm font-medium tabular-nums text-ink">
                        −{formatCurrencyAmount(upcoming.totalUpcomingExpenses, currency)}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
            </section>

            {/* Financial Intelligence Snapshot */}
            {insightsOverview && (
              <section className="space-y-5 border-t border-hairline pt-8">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
                      Insights &amp; outlook
                    </h2>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Deterministic summary from your recorded history
                    </p>
                  </div>
                  <Link
                    to="/insights"
                    className="inline-flex shrink-0 items-center gap-1 text-xs text-sage transition-colors hover:text-sage-strong"
                  >
                    Full breakdown
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hairline bg-surface px-4 py-3">
                  <div>
                    <p className="text-xs font-medium text-ink">Velora AI</p>
                    <p className="text-[11px] text-ink-muted">
                      Ask about spending, test affordability, or generate a monthly review.
                    </p>
                  </div>
                  <Link
                    to="/ai"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-hairline-strong bg-canvas px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-subtle"
                  >
                    Ask Velora AI
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="space-y-1 rounded-xl border border-hairline bg-surface p-4">
                    <p className="text-[11px] font-medium text-ink-muted">
                      Projected month-end balance
                    </p>
                    <p className="text-xl font-medium tabular-nums tracking-[-0.02em] text-ink">
                      {insightsOverview.projection.status === "AVAILABLE" &&
                      insightsOverview.projection.projectedMonthEndBalance !== null
                        ? formatCurrencyAmount(
                            insightsOverview.projection.projectedMonthEndBalance,
                            currency
                          )
                        : "Needs history"}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      {insightsOverview.projection.status === "AVAILABLE"
                        ? `Estimate · ${insightsOverview.projection.daysRemaining}d remaining`
                        : "Record 1 completed prior month"}
                    </p>
                  </div>

                  <div className="space-y-1 rounded-xl border border-hairline bg-surface p-4">
                    <p className="text-[11px] font-medium text-ink-muted">Savings rate</p>
                    <p className="text-xl font-medium tabular-nums tracking-[-0.02em] text-ink">
                      {insightsOverview.financialHealth.savingsRate.available &&
                      insightsOverview.financialHealth.savingsRate.valueDisplay
                        ? insightsOverview.financialHealth.savingsRate.valueDisplay
                        : "—"}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      {insightsOverview.financialHealth.savingsRate.available
                        ? "Month-to-date of recorded income"
                        : "No income recorded yet"}
                    </p>
                  </div>

                  <div className="space-y-1 rounded-xl border border-hairline bg-surface p-4 sm:col-span-2 lg:col-span-1">
                    <p className="text-[11px] font-medium text-ink-muted">Alerts</p>
                    <p className="text-xl font-medium tabular-nums tracking-[-0.02em] text-ink">
                      {insightsOverview.unreadNotifications}{" "}
                      <span className="text-xs font-normal text-ink-muted">unread</span>
                    </p>
                    <Link
                      to="/notifications"
                      className="inline-flex items-center gap-1 text-[11px] text-sage hover:text-sage-strong"
                    >
                      Open notification centre
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>

                {insightsOverview.spending.insights.length > 0 && (
                  <ul className="divide-y divide-hairline border-t border-hairline">
                    {insightsOverview.spending.insights.slice(0, 2).map((insight) => (
                      <li key={insight.id} className="py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              insight.severity === "CRITICAL"
                                ? "bg-danger"
                                : insight.severity === "WARNING"
                                  ? "bg-terracotta"
                                  : "bg-sage"
                            }`}
                          />
                          <p className="text-xs font-medium text-ink">{insight.title}</p>
                        </div>
                        <p className="mt-1 pl-3.5 text-xs text-ink-secondary">
                          {insight.explanation}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* Spending Breakdown */}
            <section className="space-y-5 border-t border-hairline pt-8">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
                    Spending distribution
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Top expense categories for {formatYearMonth(currentMonth, true)}
                  </p>
                </div>
                <Link
                  to="/analytics"
                  className="inline-flex shrink-0 items-center gap-1 text-xs text-sage transition-colors hover:text-sage-strong"
                >
                  Analytics
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <SpendingDonutChart
                categories={spendingQuery.data?.categories ?? []}
                totalExpenses={spendingQuery.data?.totalExpenses ?? "0.00"}
                currency={currency}
                compact
              />
            </section>

            {/* Recent Transactions Ledger */}
            <section className="space-y-4 border-t border-hairline pt-8">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
                  Recent transactions
                </h2>
                <Link
                  to="/transactions"
                  className="inline-flex shrink-0 items-center gap-1 text-xs text-sage transition-colors hover:text-sage-strong"
                >
                  View ledger
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>

              {recentQuery.isLoading ? (
                <div className="space-y-3 border-t border-hairline pt-4">
                  {[0, 1, 2].map((index) => (
                    <div key={index} className="h-11 animate-pulse rounded bg-subtle" />
                  ))}
                </div>
              ) : recentItems.length === 0 ? (
                <div className="border-t border-dashed border-hairline py-10 text-center">
                  <p className="text-sm font-medium text-ink-secondary">
                    No transactions recorded yet
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Add your first income or expense to begin tracking.
                  </p>
                  <Button onClick={openAddModal} size="sm" className="mt-4">
                    <Plus className="h-3.5 w-3.5" />
                    Add transaction
                  </Button>
                </div>
              ) : (
                <ul className="divide-y divide-hairline border-t border-hairline">
                  {recentItems.map((tx) => {
                    const isIncome = tx.type === "INCOME";
                    return (
                      <li
                        key={tx.id}
                        className="group flex items-center justify-between gap-4 py-3.5 transition-colors hover:bg-subtle/50 sm:px-2 sm:-mx-2 sm:rounded-md"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-medium text-ink">
                              {tx.description}
                            </p>
                            {tx.isRecurring && tx.recurringSourceType && (
                              <span className="rounded-[4px] bg-sage-soft px-1.5 py-0.5 text-[10px] font-medium text-sage">
                                {getRecurringSourceLabel(tx.recurringSourceType)}
                              </span>
                            )}
                            {!tx.includedInBalance && (
                              <span className="rounded-[4px] bg-terracotta-soft px-1.5 py-0.5 text-[10px] font-medium text-terracotta">
                                Pre-opening
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {tx.categoryName} · {getPaymentMethodLabel(tx.paymentMethod)} ·{" "}
                            {formatShortDate(tx.transactionDate)}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={`text-sm font-medium tabular-nums ${
                              isIncome ? "text-positive" : "text-ink"
                            }`}
                          >
                            {isIncome ? "+" : "−"}
                            {formatCurrencyAmount(tx.amount, currency)}
                          </span>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(tx)}
                              aria-label={`Edit ${tx.description}`}
                              className="rounded-md p-1.5 text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setFeedback(null);
                                setActionError(null);
                                setDeletingTx(tx);
                              }}
                              aria-label={`Delete ${tx.description}`}
                              className="rounded-md p-1.5 text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}

        <SystemStatusCard />
      </div>

      <TransactionFormModal
        open={isModalOpen}
        preferredCurrency={currency}
        transaction={editingTx}
        onClose={() => setIsModalOpen(false)}
        onSaved={() =>
          setFeedback(editingTx ? "Transaction updated." : "Transaction recorded.")
        }
        onRequestDelete={(tx) => {
          setIsModalOpen(false);
          setFeedback(null);
          setActionError(null);
          setDeletingTx(tx);
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(deletingTx)}
        title="Delete transaction?"
        description={
          deletingTx
            ? `Permanently remove "${deletingTx.description}" (${formatCurrencyAmount(deletingTx.amount, currency)}) and recalculate your tracked balance?`
            : ""
        }
        isDeleting={deleteMutation.isPending}
        onCancel={() => setDeletingTx(null)}
        onConfirm={() => {
          if (deletingTx) deleteMutation.mutate(deletingTx.id);
        }}
      />
    </AppShell>
  );
}
