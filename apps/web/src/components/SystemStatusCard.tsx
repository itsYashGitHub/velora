import { useQuery } from "@tanstack/react-query";
import { Activity, Database, RefreshCw, Server } from "lucide-react";
import { formatUtcTimestamp } from "@velora/shared-utils";
import { veloraApiClient } from "../lib/api";

export function SystemStatusCard() {
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["system-health"],
    queryFn: ({ signal }) => veloraApiClient.getHealth(signal),
    retry: 1,
    refetchOnWindowFocus: false,
  });

  const isHealthy = data?.status === "UP" && data.database.status === "UP";

  return (
    <section
      aria-label="Platform connectivity status"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card dark:border-slate-800 dark:bg-velora-charcoal"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-velora-slate dark:text-slate-200">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Backend &amp; Database Connectivity
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Endpoint: <code className="font-mono">{veloraApiClient.baseUrl}/api/v1/health</code>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-velora-slate dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Verify connection
        </button>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-velora-navy/70">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
              <Server className="h-3.5 w-3.5" />
              API Service
            </span>
            <StatusBadge
              loading={isPending}
              ok={Boolean(data && data.status === "UP")}
              error={isError}
              label={isPending ? "Checking" : isError ? "Offline" : data?.status ?? "Unknown"}
            />
          </div>
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            {data ? `${data.service} (${data.environment})` : "Spring Boot Modular Monolith"}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {data
              ? `Version ${data.version} · Checked ${formatUtcTimestamp(data.timestamp)}`
              : isError
                ? error instanceof Error
                  ? error.message
                  : "Backend service unreachable"
                : "Establishing connection..."}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-velora-navy/70">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
              <Database className="h-3.5 w-3.5" />
              PostgreSQL
            </span>
            <StatusBadge
              loading={isPending}
              ok={Boolean(data && data.database.status === "UP")}
              error={isError || data?.database.status === "DOWN"}
              label={
                isPending
                  ? "Checking"
                  : isError
                    ? "Unavailable"
                    : data?.database.status ?? "Unknown"
              }
            />
          </div>
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            {data ? data.database.engine : "PostgreSQL 16 (Flyway Managed)"}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {isHealthy
              ? "Relational persistence ready for upcoming domain migrations."
              : "Start PostgreSQL and the Spring Boot API to verify live connectivity."}
          </p>
        </div>
      </div>
    </section>
  );
}

function StatusBadge({
  loading,
  ok,
  error,
  label,
}: {
  loading: boolean;
  ok: boolean;
  error: boolean;
  label: string;
}) {
  if (loading) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200/70 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
        {label}
      </span>
    );
  }

  if (ok && !error) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        {label}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      {label}
    </span>
  );
}
