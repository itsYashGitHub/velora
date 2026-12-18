import type { ReactNode } from "react";
import { LockKeyhole, Moon, ShieldCheck, Sun } from "lucide-react";
import { VELORA_BRAND } from "@velora/shared-utils";
import { VeloraLogo } from "../VeloraLogo";
import { useTheme } from "../../lib/theme";

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  const { resolvedTheme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-velora-navy dark:text-slate-50">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-6">
        <header className="flex items-center justify-between">
          <VeloraLogo />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} theme`}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-velora-charcoal dark:text-slate-300 dark:hover:bg-velora-slate dark:hover:text-white"
          >
            {resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        <main className="grid flex-1 items-center gap-12 py-10 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="hidden space-y-6 lg:block">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-600/20 bg-teal-500/10 px-3 py-1 text-xs font-medium text-teal-700 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-300">
              {VELORA_BRAND.milestone}
            </div>
            <h1 className="max-w-lg text-4xl font-semibold leading-tight tracking-tight text-slate-900 dark:text-slate-50">
              {VELORA_BRAND.tagline}
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              One private account across Web, Android, and iOS — engineered with short-lived
              JWT access tokens, rotating HttpOnly refresh cookies, and server-side ownership
              isolation.
            </p>

            <div className="grid max-w-md gap-3 pt-2">
              <div className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-velora-charcoal">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-velora-teal dark:text-velora-teal-light" />
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    BCrypt &amp; Hashed Sessions
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Passwords and refresh tokens are never stored in plain text or browser
                    localStorage.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-velora-charcoal">
                <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-velora-teal dark:text-velora-teal-light" />
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Automatic Session Rotation
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Refresh tokens rotate on every renewal with server-side reuse detection.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="mx-auto w-full max-w-md">
            <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-card sm:p-8 dark:border-slate-800 dark:bg-velora-charcoal">
              <div className="mb-6 space-y-1.5">
                <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                  {title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
              </div>
              {children}
            </div>
            {footer && <div className="mt-5 text-center text-xs text-slate-600 dark:text-slate-400">{footer}</div>}
          </section>
        </main>
      </div>
    </div>
  );
}
