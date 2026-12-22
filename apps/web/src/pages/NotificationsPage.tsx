import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellOff, Check, CheckCheck, RefreshCw, X } from "lucide-react";
import type { NotificationItem } from "@velora/shared-types";
import { formatRelativeTimestamp, getNotificationTypeLabel } from "@velora/shared-utils";
import { AppShell } from "../components/layout/AppShell";
import { AlertBanner } from "../components/ui/AlertBanner";
import { Button } from "../components/ui/Button";
import { veloraApiClient } from "../lib/api";

type FilterTab = "ALL" | "UNREAD";

function severityAccent(severity: NotificationItem["severity"]): string {
  switch (severity) {
    case "CRITICAL":
      return "bg-danger";
    case "WARNING":
      return "bg-terracotta";
    default:
      return "bg-sage";
  }
}

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<FilterTab>("ALL");
  const [page, setPage] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  const notificationsQuery = useQuery({
    queryKey: ["notifications", filter, page],
    queryFn: ({ signal }) =>
      veloraApiClient.listNotifications(
        {
          status: filter === "UNREAD" ? "UNREAD" : undefined,
          page,
          size: 20,
        },
        signal
      ),
  });

  const unreadQuery = useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: ({ signal }) => veloraApiClient.getUnreadNotificationCount(signal),
  });

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      queryClient.invalidateQueries({ queryKey: ["insights"] }),
    ]);
  };

  const markReadMutation = useMutation({
    mutationFn: (id: string) => veloraApiClient.markNotificationRead(id),
    onSuccess: invalidateAll,
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => veloraApiClient.markAllNotificationsRead(),
    onSuccess: async (res) => {
      setFeedback(
        res.updatedCount > 0
          ? `Marked ${res.updatedCount} notification${res.updatedCount === 1 ? "" : "s"} as read.`
          : "All notifications are already read."
      );
      await invalidateAll();
    },
  });

  const dismissMutation = useMutation({
    mutationFn: (id: string) => veloraApiClient.dismissNotification(id),
    onSuccess: invalidateAll,
  });

  const evaluateMutation = useMutation({
    mutationFn: () => veloraApiClient.evaluateNotifications(),
    onSuccess: async (res) => {
      setFeedback(
        res.createdCount > 0
          ? `Found ${res.createdCount} new alert${res.createdCount === 1 ? "" : "s"}.`
          : "No new alerts triggered."
      );
      await invalidateAll();
    },
  });

  const items = notificationsQuery.data?.items ?? [];
  const unreadCount = unreadQuery.data?.unreadCount ?? 0;

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-muted">
              In-app alerts
            </p>
            <h1 className="text-2xl font-medium tracking-[-0.02em] text-ink">Notifications</h1>
            <p className="text-xs text-ink-muted">
              Deduplicated budget warnings, spending alerts, low-balance notices, and upcoming
              expected recurring reminders.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              className="h-9"
              isLoading={evaluateMutation.isPending}
              onClick={() => {
                setFeedback(null);
                evaluateMutation.mutate();
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Check alerts
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="h-9"
              disabled={unreadCount === 0 || markAllReadMutation.isPending}
              onClick={() => {
                setFeedback(null);
                markAllReadMutation.mutate();
              }}
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </Button>
          </div>
        </header>

        {feedback && <AlertBanner variant="info" message={feedback} />}

        {/* Tabs */}
        <div className="flex items-center gap-6 border-b border-hairline">
          {(["ALL", "UNREAD"] as const).map((tab) => {
            const active = filter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setFilter(tab);
                  setPage(0);
                }}
                className={`relative pb-2.5 text-xs transition-colors ${
                  active
                    ? "font-medium text-ink after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[1.5px] after:bg-sage"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {tab === "ALL" ? "All notifications" : `Unread (${unreadCount})`}
              </button>
            );
          })}
        </div>

        {notificationsQuery.isLoading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="h-20 animate-pulse rounded-lg bg-subtle" />
            ))}
          </div>
        ) : notificationsQuery.isError ? (
          <AlertBanner
            variant="error"
            message="Unable to load notifications right now."
          />
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-hairline py-14 text-center">
            <BellOff className="h-5 w-5 text-ink-muted" />
            <p className="mt-3 text-sm font-medium text-ink-secondary">
              {filter === "UNREAD" ? "You're all caught up" : "No notifications yet"}
            </p>
            <p className="mt-1 max-w-sm text-xs text-ink-muted">
              {filter === "UNREAD"
                ? "Unread budget warnings, unusual spending alerts, and upcoming reminders appear here."
                : "Alerts are generated automatically when budgets approach limits, spending spikes, or recurring entries are coming up."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <ul className="divide-y divide-hairline border-y border-hairline">
              {items.map((item) => {
                const isUnread = item.status === "UNREAD";
                return (
                  <li
                    key={item.id}
                    className={`flex items-start gap-3.5 py-4 transition-colors ${
                      isUnread ? "" : "opacity-75"
                    }`}
                  >
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                        isUnread ? severityAccent(item.severity) : "bg-hairline-strong"
                      }`}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p
                          className={`text-sm ${
                            isUnread ? "font-semibold text-ink" : "font-medium text-ink-secondary"
                          }`}
                        >
                          {item.title}
                        </p>
                        <span className="text-[11px] text-ink-muted">
                          {getNotificationTypeLabel(item.type)} ·{" "}
                          {formatRelativeTimestamp(item.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-ink-secondary">
                        {item.description}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {isUnread && (
                        <button
                          type="button"
                          onClick={() => markReadMutation.mutate(item.id)}
                          aria-label={`Mark "${item.title}" as read`}
                          title="Mark as read"
                          className="rounded-md p-1.5 text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => dismissMutation.mutate(item.id)}
                        aria-label={`Dismiss "${item.title}"`}
                        title="Dismiss"
                        className="rounded-md p-1.5 text-ink-muted transition-colors hover:bg-subtle hover:text-danger"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>

            {notificationsQuery.data && notificationsQuery.data.totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs text-ink-muted">
                <span>
                  Page {notificationsQuery.data.page + 1} of {notificationsQuery.data.totalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!notificationsQuery.data.hasPrevious}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!notificationsQuery.data.hasNext}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
