import { ArrowRight, Globe, ShieldCheck, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { VELORA_BRAND, formatDisplayDate } from "@velora/shared-utils";
import { SystemStatusCard } from "../components/SystemStatusCard";
import { AppShell } from "../components/layout/AppShell";
import { useAuth } from "../lib/auth";

export function WelcomePage() {
  const { user } = useAuth();
  const firstName = user?.fullName.split(/\s+/)[0] ?? "there";

  return (
    <AppShell>
      <div className="space-y-8">
        <section className="space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-600/20 bg-teal-500/10 px-3 py-1 text-xs font-medium text-teal-700 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-300">
            <span className="h-1.5 w-1.5 rounded-full bg-velora-teal dark:bg-velora-teal-light" />
            {VELORA_BRAND.milestone}
          </div>

          <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Welcome back, {firstName}
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Your Velora account is authenticated and synced with PostgreSQL. Accounts, transactions,
            and budgeting workflows will arrive in upcoming milestones.
          </p>
        </section>

        {user && (
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-velora-charcoal">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                Account Status
              </div>
              <p className="mt-2.5 text-lg font-semibold text-slate-900 dark:text-slate-50">
                {user.accountStatus}
              </p>
              <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                {user.email}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-velora-charcoal">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Wallet className="h-4 w-4 text-velora-teal dark:text-velora-teal-light" />
                Preferred Currency
              </div>
              <p className="mt-2.5 text-lg font-semibold text-slate-900 dark:text-slate-50">
                {user.preferences.preferredCurrency}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Default reporting currency
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-velora-charcoal">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Globe className="h-4 w-4 text-velora-teal dark:text-velora-teal-light" />
                Timezone
              </div>
              <p className="mt-2.5 text-lg font-semibold text-slate-900 dark:text-slate-50">
                {user.preferences.timezone}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Member since {formatDisplayDate(user.createdAt)}
              </p>
            </div>
          </section>
        )}

        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-velora-charcoal">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Manage your profile &amp; preferences
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Update your display name, preferred currency, or timezone anytime.
            </p>
          </div>
          <Link
            to="/profile"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-velora-teal px-4 py-2 text-xs font-medium text-white transition hover:bg-teal-700 dark:bg-velora-teal-light dark:text-velora-navy dark:hover:bg-teal-300"
          >
            Open profile
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <SystemStatusCard />
      </div>
    </AppShell>
  );
}
