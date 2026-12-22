import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import type { FinancialHealthIndicator } from "@velora/shared-types";
import {
  formatCurrencyAmount,
  formatShortDate,
  getCurrentYearMonth,
  getInsightCategoryLabel,
  getRecurringSourceLabel,
} from "@velora/shared-utils";
import { MonthSelector } from "../components/finance/MonthSelector";
import { AppShell } from "../components/layout/AppShell";
import { AlertBanner } from "../components/ui/AlertBanner";
import { Button } from "../components/ui/Button";
import { veloraApiClient } from "../lib/api";
import { useAuth } from "../lib/auth";

function indicatorToneClass(status: FinancialHealthIndicator["status"]): string {
  switch (status) {
    case "GOOD":
      return "text-positive";
    case "WATCH":
      return "text-terracotta";
    case "CAUTION":
      return "text-danger";
    default:
      return "text-ink-muted";
  }
}

function indicatorLabel(status: FinancialHealthIndicator["status"]): string {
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

export function InsightsPage() {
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
    <AppShell>
      <div className="space-y-10">
        {/* Header */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-muted">
              Deterministic analysis
            </p>
            <h1 className="text-2xl font-medium tracking-[-0.02em] text-ink">
              Financial insights
            </h1>
            <p className="text-xs text-ink-muted">
              Month-over-month comparisons, projected month-end balance, and transparent health
              indicators computed from your recorded data.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <MonthSelector yearMonth={selectedMonth} onChange={setSelectedMonth} />
            <Button
              variant="secondary"
              size="sm"
              className="h-9"
              onClick={() => void insightsQuery.refetch()}
              aria-label="Refresh insights"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
        </header>

        {insightsQuery.isLoading ? (
          <div className="space-y-4 border-t border-hairline pt-8">
            <div className="h-6 w-48 animate-pulse rounded bg-subtle" />
            <div className="h-28 animate-pulse rounded-xl bg-subtle" />
            <div className="h-44 animate-pulse rounded-xl bg-subtle" />
          </div>
        ) : insightsQuery.isError || !spending || !projection || !health ? (
          <AlertBanner
            variant="error"
            message="Unable to load financial insights right now. Ensure the backend is running."
          />
        ) : (
          <>
            {/* 1. Projected Month-End Balance Breakdown */}
            <section className="space-y-5 border-t border-hairline pt-8">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
                    Projected month-end balance
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Estimate · {projection.daysElapsed} elapsed · {projection.daysRemaining}{" "}
                    remaining
                  </p>
                </div>
                {projection.status === "AVAILABLE" && projection.projectedMonthEndBalance !== null && (
                  <p className="text-[32px] font-medium leading-none tracking-[-0.03em] tabular-nums text-ink">
                    {formatCurrencyAmount(projection.projectedMonthEndBalance, currency)}
                  </p>
                )}
              </div>

              {projection.status === "UNCONFIGURED" ? (
                <div className="rounded-xl border border-hairline bg-surface p-5">
                  <p className="text-sm font-medium text-ink">{projection.message}</p>
                  <Link
                    to="/profile"
                    className="mt-2 inline-flex items-center gap-1 text-xs text-sage hover:text-sage-strong"
                  >
                    Configure opening balance
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              ) : (
                <div className="space-y-4 rounded-xl border border-hairline bg-surface p-5">
                  {projection.status === "INSUFFICIENT_HISTORY" && (
                    <AlertBanner variant="info" message={projection.message} />
                  )}

                  <dl className="divide-y divide-hairline">
                    <div className="flex items-baseline justify-between py-2.5 text-sm">
                      <dt className="text-ink-secondary">Current tracked balance</dt>
                      <dd className="font-medium tabular-nums text-ink">
                        {formatCurrencyAmount(projection.currentTrackedBalance, currency)}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between py-2.5 text-sm">
                      <dt className="text-ink-secondary">
                        + Expected remaining income ({projection.upcomingIncomeItems.length})
                      </dt>
                      <dd className="font-medium tabular-nums text-positive">
                        +{formatCurrencyAmount(projection.expectedRemainingIncome, currency)}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between py-2.5 text-sm">
                      <dt className="text-ink-secondary">
                        − Expected remaining recurring expenses (
                        {projection.upcomingExpenseItems.length})
                      </dt>
                      <dd className="font-medium tabular-nums text-ink">
                        −
                        {formatCurrencyAmount(
                          projection.expectedRemainingRecurringExpenses,
                          currency
                        )}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between py-2.5 text-sm">
                      <dt className="text-ink-secondary">
                        − Estimated remaining variable spending
                        {projection.dailyVariableEstimate && (
                          <span className="ml-1.5 text-xs text-ink-muted">
                            ({formatCurrencyAmount(projection.dailyVariableEstimate, currency)}/day)
                          </span>
                        )}
                      </dt>
                      <dd className="font-medium tabular-nums text-ink">
                        {projection.status === "AVAILABLE"
                          ? `−${formatCurrencyAmount(projection.estimatedRemainingVariableExpenses, currency)}`
                          : "—"}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between pt-3 text-sm font-semibold">
                      <dt className="text-ink">Projected month-end balance</dt>
                      <dd className="tabular-nums text-ink">
                        {projection.projectedMonthEndBalance !== null
                          ? formatCurrencyAmount(projection.projectedMonthEndBalance, currency)
                          : "Insufficient history"}
                      </dd>
                    </div>
                  </dl>

                  {(projection.upcomingIncomeItems.length > 0 ||
                    projection.upcomingExpenseItems.length > 0) && (
                    <div className="grid gap-4 border-t border-hairline pt-4 sm:grid-cols-2">
                      {projection.upcomingIncomeItems.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted">
                            Pending expected income
                          </p>
                          <ul className="space-y-1.5">
                            {projection.upcomingIncomeItems.map((item) => (
                              <li
                                key={`${item.scheduleId}-${item.expectedDate}`}
                                className="flex items-baseline justify-between gap-2 text-xs"
                              >
                                <span className="truncate text-ink-secondary">
                                  {item.name} · {formatShortDate(item.expectedDate)}
                                </span>
                                <span className="shrink-0 tabular-nums text-positive">
                                  +{formatCurrencyAmount(item.amount, currency)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {projection.upcomingExpenseItems.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted">
                            Pending EMIs &amp; subscriptions
                          </p>
                          <ul className="space-y-1.5">
                            {projection.upcomingExpenseItems.map((item) => (
                              <li
                                key={`${item.scheduleId}-${item.expectedDate}`}
                                className="flex items-baseline justify-between gap-2 text-xs"
                              >
                                <span className="truncate text-ink-secondary">
                                  {item.name} ({getRecurringSourceLabel(item.sourceType)}) ·{" "}
                                  {formatShortDate(item.expectedDate)}
                                </span>
                                <span className="shrink-0 tabular-nums text-ink">
                                  −{formatCurrencyAmount(item.amount, currency)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-1 border-t border-hairline pt-3 text-[11px] leading-relaxed text-ink-muted">
                    <p>{projection.methodology}</p>
                    <p>{projection.disclaimer}</p>
                  </div>
                </div>
              )}
            </section>

            {/* 2. Key Insights Feed */}
            <section className="space-y-4 border-t border-hairline pt-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
                    Spending insights
                  </h2>
                  <p className="mt-0.5 text-xs text-ink-muted">{spending.comparisonLabel}</p>
                </div>
                <span className="rounded-[4px] bg-subtle px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink-secondary">
                  {spending.comparisonMode === "MONTH_TO_DATE" ? "Month-to-date" : "Full month"}
                </span>
              </div>

              {spending.insights.length === 0 ? (
                <p className="border-t border-hairline pt-4 text-xs leading-relaxed text-ink-muted">
                  No standout spending patterns yet for this period. As more transactions are
                  recorded, Velora will highlight meaningful changes automatically.
                </p>
              ) : (
                <ul className="divide-y divide-hairline border-t border-hairline">
                  {spending.insights.map((insight) => (
                    <li key={insight.id} className="space-y-1.5 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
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
                          <h3 className="text-sm font-medium text-ink">{insight.title}</h3>
                        </div>
                        <span className="text-[11px] text-ink-muted">
                          {getInsightCategoryLabel(insight.category)} · {insight.comparisonPeriod}
                        </span>
                      </div>
                      <p className="pl-3.5 text-xs leading-relaxed text-ink-secondary">
                        {insight.explanation}
                      </p>
                      {insight.recommendedAction && (
                        <p className="pl-3.5 text-[11px] text-ink-muted">
                          Suggested action: {insight.recommendedAction}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* 3. Financial Health Overview (transparent metrics, no arbitrary score) */}
            <section className="space-y-4 border-t border-hairline pt-8">
              <div>
                <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
                  Financial health indicators
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Six transparent metrics explained directly — no opaque scores.
                </p>
              </div>

              <div className="grid gap-x-8 divide-y divide-hairline border-t border-hairline sm:grid-cols-2 sm:divide-y-0">
                {healthItems.map((item) => (
                  <div
                    key={item.key}
                    className="flex flex-col justify-between gap-1.5 border-b border-hairline py-4"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-medium text-ink-secondary">{item.label}</span>
                      <span className={`text-[11px] font-medium ${indicatorToneClass(item.status)}`}>
                        {indicatorLabel(item.status)}
                      </span>
                    </div>
                    <p className="text-xl font-medium tabular-nums tracking-[-0.02em] text-ink">
                      {item.available && item.valueDisplay ? item.valueDisplay : "—"}
                    </p>
                    <p className="text-[11px] leading-relaxed text-ink-muted">{item.explanation}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* 4. Period & Category Comparisons */}
            <section className="space-y-4 border-t border-hairline pt-8">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
                  Category comparisons
                </h2>
                <p className="text-xs text-ink-muted">{spending.comparisonLabel}</p>
              </div>

              {spending.categoryComparisons.length === 0 ? (
                <p className="border-t border-hairline pt-4 text-xs text-ink-muted">
                  No category expenses recorded for either period.
                </p>
              ) : (
                <div className="overflow-x-auto border-t border-hairline">
                  <table className="w-full min-w-[540px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-hairline text-[11px] text-ink-muted">
                        <th className="py-2.5 pr-4 font-medium">Category</th>
                        <th className="px-3 py-2.5 text-right font-medium">Current</th>
                        <th className="px-3 py-2.5 text-right font-medium">Previous</th>
                        <th className="px-3 py-2.5 text-right font-medium">Change</th>
                        <th className="px-3 py-2.5 text-right font-medium">3-mo avg</th>
                        <th className="py-2.5 pl-3 text-right font-medium">Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {spending.categoryComparisons.map((row) => {
                        const isUp = row.deltaAmount.startsWith("-") === false && row.deltaAmount !== "0.00";
                        const isDown = row.deltaAmount.startsWith("-");
                        return (
                          <tr key={row.categoryId}>
                            <td className="py-3 pr-4 font-medium text-ink">{row.categoryName}</td>
                            <td className="px-3 py-3 text-right tabular-nums text-ink">
                              {formatCurrencyAmount(row.currentAmount, currency)}
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums text-ink-secondary">
                              {formatCurrencyAmount(row.previousAmount, currency)}
                            </td>
                            <td
                              className={`px-3 py-3 text-right tabular-nums ${
                                isUp
                                  ? "text-terracotta"
                                  : isDown
                                    ? "text-positive"
                                    : "text-ink-muted"
                              }`}
                            >
                              {row.deltaAmount === "0.00"
                                ? "—"
                                : `${isUp ? "+" : ""}${formatCurrencyAmount(row.deltaAmount, currency)}`}
                              {row.deltaPercent !== null && (
                                <span className="ml-1 text-[10px]">
                                  ({isUp ? "+" : ""}
                                  {row.deltaPercent}%)
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums text-ink-muted">
                              {row.threeMonthAverage !== null
                                ? formatCurrencyAmount(row.threeMonthAverage, currency)
                                : "—"}
                            </td>
                            <td className="py-3 pl-3 text-right tabular-nums text-ink-secondary">
                              {row.sharePercent}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* 5. Unusual Spending & Recurring Commitments */}
            <section className="grid gap-10 border-t border-hairline pt-8 lg:grid-cols-2">
              <div className="space-y-3">
                <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
                  Unusual spending observations
                </h2>
                {spending.unusualObservations.length === 0 ? (
                  <p className="border-t border-hairline pt-4 text-xs leading-relaxed text-ink-muted">
                    No unusually high daily spending detected against your 3-month category
                    baselines. Categories need at least 2 prior months and 3 entries before alerts
                    trigger.
                  </p>
                ) : (
                  <ul className="divide-y divide-hairline border-t border-hairline">
                    {spending.unusualObservations.map((obs) => (
                      <li key={`${obs.categoryId}-${obs.observedDate}`} className="space-y-1 py-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs font-medium text-ink">
                            {obs.categoryName} · {formatShortDate(obs.observedDate)}
                          </span>
                          <span className="text-xs font-medium tabular-nums text-terracotta">
                            {formatCurrencyAmount(obs.observedAmount, currency)}
                          </span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-ink-muted">
                          {obs.explanation}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
                    Monthly recurring commitments
                  </h2>
                  <Link
                    to="/recurring"
                    className="inline-flex items-center gap-1 text-xs text-sage hover:text-sage-strong"
                  >
                    Manage
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                <dl className="divide-y divide-hairline border-t border-hairline text-xs">
                  <div className="flex items-baseline justify-between py-3">
                    <dt className="text-ink-secondary">
                      Expected recurring income ({spending.recurringSummary.activeIncomeSchedules})
                    </dt>
                    <dd className="font-medium tabular-nums text-positive">
                      {formatCurrencyAmount(
                        spending.recurringSummary.monthlyRecurringIncome,
                        currency
                      )}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between py-3">
                    <dt className="text-ink-secondary">
                      EMIs ({spending.recurringSummary.activeEmiSchedules})
                    </dt>
                    <dd className="font-medium tabular-nums text-ink">
                      {formatCurrencyAmount(spending.recurringSummary.monthlyEmiTotal, currency)}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between py-3">
                    <dt className="text-ink-secondary">
                      Subscriptions ({spending.recurringSummary.activeSubscriptionSchedules})
                    </dt>
                    <dd className="font-medium tabular-nums text-ink">
                      {formatCurrencyAmount(
                        spending.recurringSummary.monthlySubscriptionTotal,
                        currency
                      )}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between py-3 font-medium">
                    <dt className="text-ink">Total monthly equivalent</dt>
                    <dd className="tabular-nums text-ink">
                      {formatCurrencyAmount(
                        spending.recurringSummary.totalMonthlyCommitments,
                        currency
                      )}
                      {spending.recurringSummary.commitmentsPercentOfIncome !== null && (
                        <span className="ml-1.5 font-normal text-ink-muted">
                          ({spending.recurringSummary.commitmentsPercentOfIncome}% of income)
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
