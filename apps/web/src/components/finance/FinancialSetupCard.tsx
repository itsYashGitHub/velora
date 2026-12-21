import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { VeloraApiError } from "@velora/api-client";
import { getTodayIsoDate } from "@velora/shared-utils";
import { createFinancialProfileSchema, extractFieldErrors } from "@velora/validation";
import { veloraApiClient } from "../../lib/api";
import { AlertBanner } from "../ui/AlertBanner";
import { Button } from "../ui/Button";
import { FormField } from "../ui/FormField";

interface FinancialSetupCardProps {
  preferredCurrency: string;
  onConfigured?: () => void;
}

export function FinancialSetupCard({
  preferredCurrency,
  onConfigured,
}: FinancialSetupCardProps) {
  const queryClient = useQueryClient();
  const [openingBalance, setOpeningBalance] = useState("");
  const [openingBalanceDate, setOpeningBalanceDate] = useState(getTodayIsoDate());
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;
    setApiError(null);

    const parsed = createFinancialProfileSchema.safeParse({
      openingBalance,
      openingBalanceDate,
    });
    if (!parsed.success) {
      setFieldErrors(extractFieldErrors(parsed.error));
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      await veloraApiClient.createFinancialProfile(parsed.data);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["balance-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["financial-profile"] }),
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
      ]);
      onConfigured?.();
    } catch (error) {
      setApiError(
        error instanceof VeloraApiError
          ? error.message
          : "Unable to save your opening balance right now."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="rounded-xl border border-hairline bg-surface p-6 sm:p-8">
      <div className="max-w-lg space-y-1.5">
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted">
          Getting started
        </p>
        <h2 className="text-lg font-semibold tracking-[-0.015em] text-ink">
          Set up your opening balance
        </h2>
        <p className="text-sm leading-relaxed text-ink-secondary">
          Enter the total money you currently have and the date you want tracking to begin. This
          baseline is not counted as new income.
        </p>
      </div>

      <form onSubmit={(event) => void handleSubmit(event)} noValidate className="mt-6 space-y-5">
        {apiError && <AlertBanner variant="error" message={apiError} />}

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label={`Opening balance (${preferredCurrency})`}
            name="openingBalance"
            inputMode="decimal"
            placeholder="20000.00"
            value={openingBalance}
            onChange={(e) => setOpeningBalance(e.target.value)}
            error={fieldErrors.openingBalance}
            hint="Enter 0 to begin from zero."
            className="tabular-nums"
          />

          <FormField
            label="Opening balance date"
            name="openingBalanceDate"
            type="date"
            value={openingBalanceDate}
            onChange={(e) => setOpeningBalanceDate(e.target.value)}
            error={fieldErrors.openingBalanceDate}
            hint="Earlier entries won't affect your tracked balance."
          />
        </div>

        <p className="border-t border-hairline pt-4 text-xs leading-relaxed text-ink-muted">
          Velora tracks an estimated figure using{" "}
          <span className="font-medium text-ink-secondary">
            Opening Balance + Income − Expenses
          </span>
          . Credit-card purchases count as expenses when recorded. You can edit this anytime in
          Profile.
        </p>

        <div className="flex justify-end">
          <Button type="submit" isLoading={isSubmitting}>
            {isSubmitting ? "Saving..." : "Start tracking"}
          </Button>
        </div>
      </form>
    </section>
  );
}
