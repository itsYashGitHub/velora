import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { VeloraApiError } from "@velora/api-client";
import {
  COMMON_CURRENCIES,
  COMMON_TIMEZONES,
  formatDisplayDate,
  getTodayIsoDate,
} from "@velora/shared-utils";
import {
  createFinancialProfileSchema,
  extractFieldErrors,
  updateProfileSchema,
} from "@velora/validation";
import { AppShell } from "../components/layout/AppShell";
import { AlertBanner } from "../components/ui/AlertBanner";
import { Button } from "../components/ui/Button";
import { FormField } from "../components/ui/FormField";
import { veloraApiClient } from "../lib/api";
import { useAuth } from "../lib/auth";

export function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [preferredCurrency, setPreferredCurrency] = useState(
    user?.preferences.preferredCurrency ?? "INR"
  );
  const [timezone, setTimezone] = useState(user?.preferences.timezone ?? "Asia/Kolkata");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [openingBalance, setOpeningBalance] = useState("");
  const [openingBalanceDate, setOpeningBalanceDate] = useState(getTodayIsoDate());
  const [lowBalanceThreshold, setLowBalanceThreshold] = useState("");
  const [financeErrors, setFinanceErrors] = useState<Record<string, string>>({});
  const [financeApiError, setFinanceApiError] = useState<string | null>(null);
  const [financeSuccess, setFinanceSuccess] = useState<string | null>(null);
  const [isSavingFinance, setIsSavingFinance] = useState(false);

  const balanceQuery = useQuery({
    queryKey: ["balance-summary"],
    queryFn: ({ signal }) => veloraApiClient.getBalanceSummary(signal),
  });

  const financialProfileQuery = useQuery({
    queryKey: ["financial-profile"],
    queryFn: ({ signal }) => veloraApiClient.getFinancialProfile(signal),
    enabled: Boolean(balanceQuery.data?.configured),
    retry: 0,
  });

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPreferredCurrency(user.preferences.preferredCurrency);
      setTimezone(user.preferences.timezone);
    }
  }, [user]);

  useEffect(() => {
    if (balanceQuery.data?.configured) {
      setOpeningBalance(balanceQuery.data.openingBalance);
      if (balanceQuery.data.openingBalanceDate) {
        setOpeningBalanceDate(balanceQuery.data.openingBalanceDate);
      }
    }
  }, [balanceQuery.data]);

  useEffect(() => {
    if (financialProfileQuery.data) {
      setLowBalanceThreshold(financialProfileQuery.data.lowBalanceThreshold ?? "");
    }
  }, [financialProfileQuery.data]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setApiError(null);
    setSuccessMessage(null);

    const validation = updateProfileSchema.safeParse({
      fullName,
      preferredCurrency,
      timezone,
    });
    if (!validation.success) {
      setFieldErrors(extractFieldErrors(validation.error));
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      await updateProfile(validation.data);
      await queryClient.invalidateQueries({ queryKey: ["balance-summary"] });
      setSuccessMessage("Profile preferences saved.");
    } catch (error) {
      setApiError(
        error instanceof VeloraApiError
          ? error.message
          : "Unable to update your profile right now."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFinanceSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFinanceApiError(null);
    setFinanceSuccess(null);

    const trimmedThreshold = lowBalanceThreshold.trim();
    const parsed = createFinancialProfileSchema.safeParse({
      openingBalance,
      openingBalanceDate,
      lowBalanceThreshold: trimmedThreshold.length > 0 ? trimmedThreshold : undefined,
    });
    if (!parsed.success) {
      setFinanceErrors(extractFieldErrors(parsed.error));
      return;
    }

    setFinanceErrors({});
    setIsSavingFinance(true);
    try {
      if (balanceQuery.data?.configured) {
        await veloraApiClient.updateFinancialProfile({
          openingBalance: parsed.data.openingBalance,
          openingBalanceDate: parsed.data.openingBalanceDate,
          ...(trimmedThreshold.length > 0
            ? { lowBalanceThreshold: parsed.data.lowBalanceThreshold }
            : { clearLowBalanceThreshold: true }),
        });
        setFinanceSuccess("Opening balance and alert threshold updated.");
      } else {
        await veloraApiClient.createFinancialProfile(parsed.data);
        setFinanceSuccess("Opening balance configured.");
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["balance-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["financial-profile"] }),
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
        queryClient.invalidateQueries({ queryKey: ["insights"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      ]);
    } catch (error) {
      setFinanceApiError(
        error instanceof VeloraApiError
          ? error.message
          : "Unable to save opening balance settings."
      );
    } finally {
      setIsSavingFinance(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-10">
        <header className="space-y-1">
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-ink">
            Profile &amp; preferences
          </h1>
          <p className="text-xs text-ink-muted">
            Personal details, currency, timezone, and opening balance baseline.
          </p>
        </header>

        <section className="rounded-xl border border-hairline bg-surface p-6">
          <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-5">
            {apiError && <AlertBanner variant="error" message={apiError} />}
            {successMessage && <AlertBanner variant="success" message={successMessage} />}

            <FormField
              label="Full name"
              name="fullName"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              error={fieldErrors.fullName}
            />

            <FormField
              label="Email address"
              name="email"
              value={user?.email ?? ""}
              disabled
              hint="Your account identifier is normalized to lowercase."
              className="opacity-65"
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="preferredCurrency"
                  className="block text-xs font-medium text-ink-secondary"
                >
                  Preferred currency
                </label>
                <select
                  id="preferredCurrency"
                  value={preferredCurrency}
                  onChange={(e) => setPreferredCurrency(e.target.value)}
                  className="velora-select w-full"
                >
                  {COMMON_CURRENCIES.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.label}
                    </option>
                  ))}
                </select>
                {fieldErrors.preferredCurrency && (
                  <p role="alert" className="text-xs text-danger">
                    {fieldErrors.preferredCurrency}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="timezone"
                  className="block text-xs font-medium text-ink-secondary"
                >
                  Timezone
                </label>
                <select
                  id="timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="velora-select w-full"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
                {fieldErrors.timezone && (
                  <p role="alert" className="text-xs text-danger">
                    {fieldErrors.timezone}
                  </p>
                )}
              </div>
            </div>

            {user && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-4 text-xs text-ink-muted">
                <span>Status: {user.accountStatus}</span>
                <span>Updated {formatDisplayDate(user.updatedAt)}</span>
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" isLoading={isSubmitting}>
                {isSubmitting ? "Saving..." : "Save changes"}
              </Button>
            </div>
          </form>
        </section>

        <section className="rounded-xl border border-hairline bg-surface p-6">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">Opening balance</h2>
            <p className="text-xs leading-relaxed text-ink-muted">
              Transactions dated before the opening balance date stay in history but are excluded
              from your tracked balance.
            </p>
          </div>

          <form
            onSubmit={(event) => void handleFinanceSubmit(event)}
            noValidate
            className="mt-5 space-y-4"
          >
            {financeApiError && <AlertBanner variant="error" message={financeApiError} />}
            {financeSuccess && <AlertBanner variant="success" message={financeSuccess} />}

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label={`Opening balance (${preferredCurrency})`}
                name="openingBalance"
                inputMode="decimal"
                placeholder="20000.00"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                error={financeErrors.openingBalance}
                className="tabular-nums"
              />

              <FormField
                label="Opening balance date"
                name="openingBalanceDate"
                type="date"
                value={openingBalanceDate}
                onChange={(e) => setOpeningBalanceDate(e.target.value)}
                error={financeErrors.openingBalanceDate}
              />
            </div>

            <FormField
              label={`Low balance alert threshold (${preferredCurrency}, optional)`}
              name="lowBalanceThreshold"
              inputMode="decimal"
              placeholder="Leave blank to disable"
              value={lowBalanceThreshold}
              onChange={(e) => setLowBalanceThreshold(e.target.value)}
              error={financeErrors.lowBalanceThreshold}
              hint="Triggers an in-app warning if your estimated tracked balance drops below this amount. Not a live bank balance."
              className="tabular-nums"
            />

            <div className="flex justify-end">
              <Button type="submit" isLoading={isSavingFinance}>
                {isSavingFinance
                  ? "Saving..."
                  : balanceQuery.data?.configured
                    ? "Update opening balance"
                    : "Save opening balance"}
              </Button>
            </div>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
