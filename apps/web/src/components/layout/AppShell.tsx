import type { ReactNode } from "react";
import { LogOut, Moon, Sun, User as UserIcon } from "lucide-react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { getInitials } from "@velora/shared-utils";
import { useAuth } from "../../lib/auth";
import { useTheme } from "../../lib/theme";
import { VeloraLogo } from "../VeloraLogo";
import { Button } from "../ui/Button";

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-velora-navy dark:text-slate-50">
      <header className="sticky top-0 z-10 border-b border-slate-200/80 bg-white/90 backdrop-blur-sm dark:border-slate-800 dark:bg-velora-navy/90">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center gap-6">
            <Link to="/" className="shrink-0">
              <VeloraLogo />
            </Link>

            <nav aria-label="Primary navigation" className="hidden items-center gap-1 sm:flex">
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  `rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    isActive
                      ? "bg-teal-500/10 text-teal-700 dark:bg-teal-400/10 dark:text-teal-300"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-velora-slate dark:hover:text-slate-100"
                  }`
                }
              >
                Overview
              </NavLink>
              <NavLink
                to="/profile"
                className={({ isActive }) =>
                  `rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    isActive
                      ? "bg-teal-500/10 text-teal-700 dark:bg-teal-400/10 dark:text-teal-300"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-velora-slate dark:hover:text-slate-100"
                  }`
                }
              >
                Profile
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {user && (
              <Link
                to="/profile"
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-velora-charcoal dark:text-slate-200 dark:hover:bg-velora-slate"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-velora-teal text-[10px] font-semibold text-white dark:bg-velora-teal-light dark:text-velora-navy">
                  {getInitials(user.fullName)}
                </span>
                <span className="hidden max-w-[140px] truncate md:inline">{user.fullName}</span>
                <UserIcon className="h-3.5 w-3.5 md:hidden" />
              </Link>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} theme`}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-velora-charcoal dark:text-slate-300 dark:hover:bg-velora-slate dark:hover:text-white"
            >
              {resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <Button
              variant="secondary"
              onClick={() => void handleLogout()}
              className="px-3 py-1.5 text-xs"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">{children}</main>
    </div>
  );
}
