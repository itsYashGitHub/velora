import type { ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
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
    <div className="min-h-screen bg-canvas text-ink">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col px-6 py-6">
        <header className="flex items-center justify-between">
          <VeloraLogo />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} theme`}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
          >
            {resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        <main className="grid flex-1 items-center gap-16 py-12 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="hidden max-w-md space-y-8 lg:block">
            <div className="space-y-4">
              <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-muted">
                {VELORA_BRAND.milestone}
              </p>
              <h1 className="text-4xl font-medium leading-[1.16] tracking-[-0.03em] text-ink">
                {VELORA_BRAND.tagline}
              </h1>
              <p className="text-sm leading-relaxed text-ink-secondary">
                A quiet, unified workspace to track income, plan monthly budgets, and see where
                your money goes across web and mobile.
              </p>
            </div>

            <dl className="divide-y divide-hairline border-t border-hairline text-xs">
              <div className="flex justify-between gap-6 py-3.5">
                <dt className="font-medium text-ink">Single account sync</dt>
                <dd className="text-right text-ink-muted">Web, Android &amp; iOS</dd>
              </div>
              <div className="flex justify-between gap-6 py-3.5">
                <dt className="font-medium text-ink">Exact precision</dt>
                <dd className="text-right text-ink-muted">Server-side decimal math</dd>
              </div>
              <div className="flex justify-between gap-6 py-3.5">
                <dt className="font-medium text-ink">Private by default</dt>
                <dd className="text-right text-ink-muted">Rotating hashed sessions</dd>
              </div>
            </dl>
          </section>

          <section className="mx-auto w-full max-w-[400px]">
            <div className="rounded-xl border border-hairline bg-surface p-7 sm:p-8">
              <div className="mb-6 space-y-1">
                <h2 className="text-xl font-semibold tracking-[-0.02em] text-ink">{title}</h2>
                <p className="text-xs text-ink-muted">{subtitle}</p>
              </div>
              {children}
            </div>
            {footer && <div className="mt-5 text-center text-xs text-ink-muted">{footer}</div>}
          </section>
        </main>
      </div>
    </div>
  );
}
