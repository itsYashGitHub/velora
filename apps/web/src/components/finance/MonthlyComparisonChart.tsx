import type { MonthlyComparisonPoint } from "@velora/shared-types";
import {
  formatCurrencyAmount,
  formatYearMonth,
  parseDecimalForVisual,
} from "@velora/shared-utils";

interface MonthlyComparisonChartProps {
  months: MonthlyComparisonPoint[];
  currency: string;
}

export function MonthlyComparisonChart({ months, currency }: MonthlyComparisonChartProps) {
  if (months.length === 0) {
    return null;
  }

  const maxValue = Math.max(
    1,
    ...months.flatMap((m) => [
      parseDecimalForVisual(m.totalIncome),
      parseDecimalForVisual(m.totalExpenses),
    ])
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-5 text-xs text-ink-secondary">
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-sage" />
          Income
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-terracotta" />
          Expenses
        </span>
      </div>

      <div
        className="grid items-end gap-3 border-b border-hairline pb-3 pt-2"
        style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}
      >
        {months.map((point) => {
          const incPct = Math.round((parseDecimalForVisual(point.totalIncome) / maxValue) * 100);
          const expPct = Math.round((parseDecimalForVisual(point.totalExpenses) / maxValue) * 100);
          return (
            <div key={point.yearMonth} className="flex flex-col items-center gap-2.5">
              <div className="flex h-36 w-full max-w-[52px] items-end justify-center gap-1.5">
                <div
                  title={`Income: ${formatCurrencyAmount(point.totalIncome, currency)}`}
                  className="w-1/2 rounded-t-[3px] bg-sage transition-all duration-300"
                  style={{ height: `${point.totalIncome === "0.00" ? 2 : Math.max(4, incPct)}%` }}
                />
                <div
                  title={`Expenses: ${formatCurrencyAmount(point.totalExpenses, currency)}`}
                  className="w-1/2 rounded-t-[3px] bg-terracotta transition-all duration-300"
                  style={{ height: `${point.totalExpenses === "0.00" ? 2 : Math.max(4, expPct)}%` }}
                />
              </div>
              <span className="text-[11px] text-ink-muted">
                {formatYearMonth(point.yearMonth, true).split(" ")[0]}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
