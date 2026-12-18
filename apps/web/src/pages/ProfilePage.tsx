import { useEffect, useState, type FormEvent } from "react";
import { VeloraApiError } from "@velora/api-client";
import {
  COMMON_CURRENCIES,
  COMMON_TIMEZONES,
  formatDisplayDate,
} from "@velora/shared-utils";
import { extractFieldErrors, updateProfileSchema } from "@velora/validation";
import { AppShell } from "../components/layout/AppShell";
import { AlertBanner } from "../components/ui/AlertBanner";
import { Button } from "../components/ui/Button";
import { FormField } from "../components/ui/FormField";
import { useAuth } from "../lib/auth";

export function ProfilePage() {
  const { user, updateProfile } = useAuth();

  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [preferredCurrency, setPreferredCurrency] = useState(
    user?.preferences.preferredCurrency ?? "INR"
  );
  const [timezone, setTimezone] = useState(user?.preferences.timezone ?? "Asia/Kolkata");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPreferredCurrency(user.preferences.preferredCurrency);
      setTimezone(user.preferences.timezone);
    }
  }, [user]);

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
      setSuccessMessage("Profile preferences saved.");
    } catch (error) {
      if (error instanceof VeloraApiError) {
        setApiError(error.message);
      } else {
        setApiError("Unable to update your profile right now.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Profile &amp; Preferences
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage your personal details and regional settings synced across all Velora devices.
          </p>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card dark:border-slate-800 dark:bg-velora-charcoal">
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
              hint="Your account identifier is normalized to lowercase and cannot be edited here."
              className="opacity-70"
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="preferredCurrency"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Preferred currency
                </label>
                <select
                  id="preferredCurrency"
                  value={preferredCurrency}
                  onChange={(e) => setPreferredCurrency(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-velora-teal focus:outline-none focus:ring-2 focus:ring-velora-teal/20 dark:border-slate-700 dark:bg-velora-navy dark:text-slate-50 dark:focus:border-velora-teal-light"
                >
                  {COMMON_CURRENCIES.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.label}
                    </option>
                  ))}
                </select>
                {fieldErrors.preferredCurrency && (
                  <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                    {fieldErrors.preferredCurrency}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="timezone"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Timezone
                </label>
                <select
                  id="timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-velora-teal focus:outline-none focus:ring-2 focus:ring-velora-teal/20 dark:border-slate-700 dark:bg-velora-navy dark:text-slate-50 dark:focus:border-velora-teal-light"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
                {fieldErrors.timezone && (
                  <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                    {fieldErrors.timezone}
                  </p>
                )}
              </div>
            </div>

            {user && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span>Status: {user.accountStatus}</span>
                <span>Updated: {formatDisplayDate(user.updatedAt)}</span>
              </div>
            )}

            <div className="flex justify-end">
              <Button type="submit" isLoading={isSubmitting}>
                {isSubmitting ? "Saving..." : "Save changes"}
              </Button>
            </div>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
