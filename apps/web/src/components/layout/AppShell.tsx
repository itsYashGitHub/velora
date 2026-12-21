import type { ReactNode } from "react";
import { LogOut, Moon, Sun } from "lucide-react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { getInitials } from "@velora/shared-utils";
import { useAuth } from "../../lib/auth";
import { useTheme } from "../../lib/theme";
import { VeloraLogo } from "../VeloraLogo";

const NAV_ITEMS = [
  { to: "/", label: "Overview", end: true },
  { to: "/transactions", label: "Transactions", end: false },
  { to: "/budgets", label: "Budgets", end: false },
  { to: "/recurring", label: "Recurring", end: false },
  { to: "/analytics", label: "Analytics", end: false },
  { to: "/categories", label: "Categories", end: false },
  { to: "/profile", label: "Profile", end: false },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-20 border-b border-hairline bg-canvas/95">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-5 sm:px-6">
          <div className="flex h-full items-center gap-7">
            <Link to="/" className="shrink-0">
              <VeloraLogo />
            </Link>

            <nav aria-label="Primary navigation" className="hidden h-full items-center gap-5 md:flex">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `relative flex h-full items-center text-[13px] transition-colors ${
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
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8 sm:px-6 sm:py-10">{children}</main>
    </div>
  );
}
