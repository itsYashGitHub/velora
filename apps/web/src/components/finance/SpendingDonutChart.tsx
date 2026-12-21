import { useState } from "react";
import type { CategorySpendingItem } from "@velora/shared-types";
import {
  SPENDING_CHART_COLORS,
  formatCurrencyAmount,
  parseDecimalForVisual,
} from "@velora/shared-utils";

interface SpendingDonutChartProps {
  categories: CategorySpendingItem[];
  totalExpenses: string;
  currency: string;
  compact?: boolean;
}

const SIZE = 180;
const STROKE = 20;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function SpendingDonutChart({
  categories,
  totalExpenses,
  currency,
  compact = false,
}: SpendingDonutChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (categories.length === 0) {
    return (
      <div className="border-t border-dashed border-hairline py-8 text-center">
        <p className="text-sm font-medium text-ink-secondary">No expenses for this month</p>
        <p className="mt-1 text-xs text-ink-muted">
          Recorded expense transactions will appear here grouped by category.
        </p>
      </div>
    );
  }

  const values = categories.map((item) => parseDecimalForVisual(item.amount));
  const sum = values.reduce((acc, v) => acc + v, 0);

  let cumulativeFraction = 0;
  const segments = categories.map((item, idx) => {
    const fraction = sum > 0 ? values[idx] / sum : 0;
    const dashLength = fraction * CIRCUMFERENCE;
    const dashOffset = -cumulativeFraction * CIRCUMFERENCE;
    cumulativeFraction += fraction;
    return {
      item,
      color: SPENDING_CHART_COLORS[idx % SPENDING_CHART_COLORS.length],
      dashLength,
      dashOffset,
    };
  });

  const activeSegment = activeIndex !== null ? segments[activeIndex] : null;
  const visibleList = compact ? segments.slice(0, 5) : segments;

  return (
    <div className="flex flex-col items-center gap-8 md:flex-row md:items-center">
      <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
        <svg
          width={SIZE}
          height={SIZE}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="img"
          aria-label="Category spending donut chart"
          className="-rotate-90"
        >
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            stroke="var(--v-subtle)"
            strokeWidth={STROKE}
          />
          {segments.map((seg, idx) => {
            const isHighlighted = activeIndex === null || activeIndex === idx;
            return (
              <circle
                key={seg.item.categoryId}
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                fill="none"
                stroke={seg.color}
                strokeWidth={activeIndex === idx ? STROKE + 3 : STROKE}
                strokeDasharray={`${Math.max(0, seg.dashLength - 1.5)} ${CIRCUMFERENCE}`}
                strokeDashoffset={seg.dashOffset}
                className="cursor-pointer transition-all duration-200"
                style={{ opacity: isHighlighted ? 1 : 0.3 }}
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseLeave={() => setActiveIndex(null)}
              />
            );
          })}
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <span className="max-w-[112px] truncate text-[11px] text-ink-muted">
            {activeSegment ? activeSegment.item.categoryName : "Total spent"}
          </span>
          <span className="mt-0.5 text-[15px] font-semibold tabular-nums tracking-[-0.015em] text-ink">
            {formatCurrencyAmount(
              activeSegment ? activeSegment.item.amount : totalExpenses,
              currency
            )}
          </span>
          {activeSegment && (
            <span className="mt-0.5 text-[11px] tabular-nums text-ink-secondary">
              {activeSegment.item.percentage}%
            </span>
          )}
        </div>
      </div>

      <ul className="w-full flex-1 divide-y divide-hairline">
        {visibleList.map((seg, idx) => (
          <li
            key={seg.item.categoryId}
            onMouseEnter={() => setActiveIndex(idx)}
            onMouseLeave={() => setActiveIndex(null)}
            className={`flex items-center justify-between gap-4 py-2.5 transition-colors ${
              activeIndex === idx ? "bg-subtle/60 px-2 -mx-2 rounded-md" : ""
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                style={{ backgroundColor: seg.color }}
              />
              <span className="truncate text-[13px] text-ink">{seg.item.categoryName}</span>
            </div>
            <div className="flex shrink-0 items-center gap-4 text-right">
              <span className="text-[13px] font-medium tabular-nums text-ink">
                {formatCurrencyAmount(seg.item.amount, currency)}
              </span>
              <span className="w-12 text-xs tabular-nums text-ink-muted">
                {seg.item.percentage}%
              </span>
            </div>
          </li>
        ))}
        {compact && segments.length > 5 && (
          <li className="pt-2.5 text-xs text-ink-muted">
            +{segments.length - 5} more {segments.length - 5 === 1 ? "category" : "categories"}
          </li>
        )}
      </ul>
    </div>
  );
}
