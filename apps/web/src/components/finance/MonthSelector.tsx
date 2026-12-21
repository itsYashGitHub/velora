import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatYearMonth, shiftYearMonth } from "@velora/shared-utils";

interface MonthSelectorProps {
  yearMonth: string;
  onChange: (nextYearMonth: string) => void;
  shortLabel?: boolean;
}

export function MonthSelector({ yearMonth, onChange, shortLabel = false }: MonthSelectorProps) {
  return (
    <div className="inline-flex items-center rounded-lg border border-hairline-strong bg-surface p-0.5">
      <button
        type="button"
        onClick={() => onChange(shiftYearMonth(yearMonth, -1))}
        aria-label="Previous month"
        className="flex h-8 w-8 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <span className="min-w-[126px] px-2 text-center text-xs font-medium text-ink">
        {formatYearMonth(yearMonth, shortLabel)}
      </span>
      <button
        type="button"
        onClick={() => onChange(shiftYearMonth(yearMonth, 1))}
        aria-label="Next month"
        className="flex h-8 w-8 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
