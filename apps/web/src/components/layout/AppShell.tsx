import { useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bell, Lock, LogOut, Moon, Sun } from "lucide-react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { getInitials } from "@velora/shared-utils";
import { veloraApiClient } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useTheme } from "../../lib/theme";
import { Button } from "../ui/Button";
import { VeloraLogo } from "../VeloraLogo";

const NAV_ITEMS = [
  { to: "/", label: "Overview", end: true },
  { to: "/transactions", label: "Transactions", end: false },
  { to: "/budgets", label: "Budgets", end: false },
  { to: "/recurring", label: "Recurring", end: false },
  { to: "/analytics", label: "Analytics", end: false },
  { to: "/insights", label: "Insights", end: false },
  { to: "/ai", label: "Velora AI", end: false },
  { to: "/categories", label: "Categories", end: false },
  { to: "/profile", label: "Profile", end: false },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { user, isDemo, demoNotice, dismissDemoNotice, logout } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const unreadQuery = useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: ({ signal }) => veloraApiClient.getUnreadNotificationCount(signal),
    enabled: Boolean(user),
    retry: 0,
    refetchInterval: 60_000,
  });
  const unreadCount = unreadQuery.data?.unreadCount ?? 0;

  useEffect(() => {
    if (!demoNotice) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dismissDemoNotice();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [demoNotice, dismissDemoNotice]);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const handleCreateOwnAccount = async () => {
    dismissDemoNotice();
    await logout("/register");
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-20 border-b border-hairline bg-canvas/95">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-5 sm:px-6">
          <div className="flex h-full items-center gap-7">
            <Link to="/" className="shrink-0">
              <VeloraLogo />
            </Link>

            <nav aria-label="Primary navigation" className="hidden h-full items-center gap-4 md:flex lg:gap-5">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `relative flex h-full shrink-0 items-center whitespace-nowrap text-[13px] transition-colors ${
                      isActive
                        ? "font-medium text-ink after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[1.5px] after:bg-sage"
                        : "font-normal text-ink-muted hover:text-ink"
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {user && (
              <Link
                to="/profile"
                aria-label="Account profile"
                className="flex h-8 items-center gap-2 rounded-lg px-2 text-xs text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-sage-soft text-[10px] font-medium text-sage">
                  {getInitials(user.fullName)}
                </span>
                <span className="hidden max-w-[120px] truncate lg:inline">{user.fullName}</span>
              </Link>
            )}

            <Link
              to="/notifications"
              aria-label={
                unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"
              }
              className="relative flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-terracotta px-1 text-[9px] font-semibold leading-none tabular-nums text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} theme`}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
            >
              {resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>

        <nav
          aria-label="Mobile navigation"
          className="flex gap-4 overflow-x-auto border-t border-hairline px-5 md:hidden"
        >
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative shrink-0 py-2.5 text-xs transition-colors ${
                  isActive
                    ? "font-medium text-ink after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[1.5px] after:bg-sage"
                    : "text-ink-muted hover:text-ink"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {isDemo && (
          <div className="border-t border-hairline bg-subtle/80">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-5 py-2 text-xs sm:px-6">
              <div className="flex items-center gap-2 text-ink-secondary">
                <Lock className="h-3.5 w-3.5 shrink-0 text-terracotta" />
                <span>
                  <span className="font-medium text-ink">Demo mode (read-only)</span> — sample data
                  for preview. Changes are disabled.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCreateOwnAccount()}
                className="font-medium text-sage hover:underline"
              >
                Create free account
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8 sm:px-6 sm:py-10">{children}</main>

      {demoNotice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-readonly-title"
          onClick={dismissDemoNotice}
        >
          <div
            className="w-full max-w-md rounded-xl border border-hairline bg-surface p-6 shadow-sm"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-terracotta-soft text-terracotta">
                <Lock className="h-4 w-4" />
              </span>
              <h2 id="demo-readonly-title" className="text-base font-medium text-ink">
                Demo account is read-only
              </h2>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-ink-secondary">{demoNotice}</p>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <Button type="button" variant="secondary" onClick={dismissDemoNotice}>
                Keep exploring
              </Button>
              <Button type="button" onClick={() => void handleCreateOwnAccount()}>
                Create free account
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
