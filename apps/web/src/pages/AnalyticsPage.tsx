import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  formatCurrencyAmount,
  formatYearMonth,
  getCurrentYearMonth,
} from "@velora/shared-utils";
import { BudgetProgressBar } from "../components/finance/BudgetProgressBar";
import { MonthSelector } from "../components/finance/MonthSelector";
import { MonthlyComparisonChart } from "../components/finance/MonthlyComparisonChart";
import { SpendingDonutChart } from "../components/finance/SpendingDonutChart";
import { AppShell } from "../components/layout/AppShell";
import { AlertBanner } from "../components/ui/AlertBanner";
import { veloraApiClient } from "../lib/api";
import { useAuth } from "../lib/auth";

export function AnalyticsPage() {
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
  const isNegativeSavings = summary?.netSavings.startsWith("-");

  return (
    <AppShell>
      <div className="space-y-10">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl font-medium tracking-[-0.02em] text-ink">Analytics</h1>
            <p className="text-xs text-ink-muted">
              Monthly income, spending breakdown, and 6-month trend for{" "}
              {formatYearMonth(yearMonth)}.
            </p>
          </div>
          <MonthSelector yearMonth={yearMonth} onChange={setYearMonth} />
        </header>

        {(summaryQuery.isError || spendingQuery.isError) && (
          <AlertBanner variant="error" message="Unable to load spending analytics right now." />
        )}

        {/* Quiet Editorial KPI Band */}
        <section className="grid grid-cols-2 gap-6 border-y border-hairline py-6 lg:grid-cols-4">
          <div>
            <p className="text-xs text-ink-muted">Income</p>
            <p className="mt-1.5 text-2xl font-medium tabular-nums tracking-[-0.02em] text-positive">
              {formatCurrencyAmount(summary?.totalIncome ?? "0.00", currency)}
            </p>
          </div>

          <div>
            <p className="text-xs text-ink-muted">Expenses</p>
            <p className="mt-1.5 text-2xl font-medium tabular-nums tracking-[-0.02em] text-ink">
              {formatCurrencyAmount(summary?.totalExpenses ?? "0.00", currency)}
            </p>
          </div>

          <div>
            <p className="text-xs text-ink-muted">Net savings</p>
            <p
              className={`mt-1.5 text-2xl font-medium tabular-nums tracking-[-0.02em] ${
                isNegativeSavings ? "text-danger" : "text-ink"
              }`}
            >
              {formatCurrencyAmount(summary?.netSavings ?? "0.00", currency)}
            </p>
          </div>

          <div className="space-y-2">
            <div>
              <p className="text-xs text-ink-muted">Budget used</p>
              <p className="mt-1.5 text-2xl font-medium tabular-nums tracking-[-0.02em] text-ink">
                {summary?.budget.configured && summary.budget.enabled
                  ? `${summary.budget.utilizationPercent}%`
                  : "—"}
              </p>
            </div>
            {summary?.budget.configured && summary.budget.enabled && (
              <BudgetProgressBar
                utilizationPercent={summary.budget.utilizationPercent}
                status={summary.budget.status}
                label="Budget utilization"
                compact
              />
            )}
          </div>
        </section>

        {/* Donut Breakdown */}
        <section className="space-y-5">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
              Expense distribution
            </h2>
            <p className="text-xs text-ink-muted">
              Ranked by spending amount. Income entries are excluded.
            </p>
          </div>
          {spendingQuery.isLoading ? (
            <div className="h-44 animate-pulse rounded-xl bg-subtle" />
          ) : (
            <SpendingDonutChart
              categories={spending?.categories ?? []}
              totalExpenses={spending?.totalExpenses ?? "0.00"}
              currency={currency}
            />
          )}
        </section>

        {/* 6-month Comparison */}
        <section className="space-y-6 border-t border-hairline pt-8">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
              Income vs expenses
            </h2>
            <p className="text-xs text-ink-muted">
              6-month comparison ending {formatYearMonth(yearMonth)}.
            </p>
          </div>
          {comparisonQuery.isLoading ? (
            <div className="h-44 animate-pulse rounded-xl bg-subtle" />
          ) : (
            <>
              <MonthlyComparisonChart months={comparison?.months ?? []} currency={currency} />
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-hairline text-[11px] uppercase tracking-[0.05em] text-ink-muted">
                      <th className="py-2.5 font-medium">Month</th>
                      <th className="py-2.5 text-right font-medium">Income</th>
                      <th className="py-2.5 text-right font-medium">Expenses</th>
                      <th className="py-2.5 text-right font-medium">Net savings</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {(comparison?.months ?? []).map((m) => (
                      <tr key={m.yearMonth}>
                        <td className="py-3 font-medium text-ink">
                          {formatYearMonth(m.yearMonth, true)}
                        </td>
                        <td className="py-3 text-right tabular-nums text-positive">
                          {formatCurrencyAmount(m.totalIncome, currency)}
                        </td>
                        <td className="py-3 text-right tabular-nums text-ink-secondary">
                          {formatCurrencyAmount(m.totalExpenses, currency)}
                        </td>
                        <td className="py-3 text-right font-medium tabular-nums text-ink">
                          {formatCurrencyAmount(m.netSavings, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}
