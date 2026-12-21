import type { BudgetStatus } from "@velora/shared-types";
import { parseDecimalForVisual } from "@velora/shared-utils";

interface BudgetProgressBarProps {
  utilizationPercent: string;
  status: BudgetStatus;
  label: string;
  compact?: boolean;
}

export function BudgetProgressBar({
  utilizationPercent,
  status,
  label,
  compact = false,
}: BudgetProgressBarProps) {
  const numericPct = parseDecimalForVisual(utilizationPercent);
  const clampedWidth = Math.min(100, Math.max(0, numericPct));

  const barColor =
    status === "EXCEEDED"
      ? "bg-danger"
      : status === "WARNING"
        ? "bg-terracotta"
        : "bg-sage";

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(numericPct)}
      className={`w-full overflow-hidden rounded-full bg-subtle ${compact ? "h-1.5" : "h-2"}`}
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
        style={{ width: `${clampedWidth}%` }}
      />
    </div>
  );
}
