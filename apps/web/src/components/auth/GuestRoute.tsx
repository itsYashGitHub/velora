import { Loader2 } from "lucide-react";
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../lib/auth";

export function GuestRoute() {
  const { status } = useAuth();

  if (status === "loading") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-slate-600 dark:bg-velora-navy dark:text-slate-300">
        <Loader2 className="h-6 w-6 animate-spin text-velora-teal dark:text-velora-teal-light" />
        <p className="text-xs font-medium">Checking session...</p>
      </div>
    );
  }

  if (status === "authenticated") {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
