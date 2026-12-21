import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { formatUtcTimestamp } from "@velora/shared-utils";
import { veloraApiClient } from "../lib/api";

export function SystemStatusCard() {
  const { data, isPending, isError, refetch, isFetching } = useQuery({
    queryKey: ["system-health"],
    queryFn: ({ signal }) => veloraApiClient.getHealth(signal),
    retry: 1,
    refetchOnWindowFocus: false,
  });

  const isHealthy = data?.status === "UP" && data.database.status === "UP";

  return (
    <section
      aria-label="Platform connectivity status"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-5 text-xs text-ink-muted"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <span className="inline-flex items-center gap-2 font-medium text-ink-secondary">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isPending ? "bg-ink-muted" : isHealthy ? "bg-positive" : "bg-warning"
            }`}
          />
          {isPending ? "Checking connection…" : isHealthy ? "Synced" : "Offline"}
        </span>
        {data && (
          <span>
            {data.database.engine} · Checked {formatUtcTimestamp(data.timestamp)}
          </span>
        )}
        {isError && <span>Backend unreachable ({veloraApiClient.baseUrl})</span>}
      </div>

      <button
        type="button"
        onClick={() => void refetch()}
        disabled={isFetching}
        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-ink-secondary transition-colors hover:bg-subtle hover:text-ink disabled:opacity-50"
      >
        <RefreshCw className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`} />
        Verify
      </button>
    </section>
  );
}
