import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { NotificationItem } from "@velora/shared-types";
import { formatRelativeTimestamp, getNotificationTypeLabel } from "@velora/shared-utils";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ScreenHeader } from "@/components/ScreenHeader";
import { veloraApiClient } from "@/lib/api";

function severityDotClass(severity: NotificationItem["severity"]): string {
  switch (severity) {
    case "CRITICAL":
      return "bg-velora-danger dark:bg-velora-dk-danger";
    case "WARNING":
      return "bg-velora-terracotta dark:bg-velora-dk-terracotta";
    default:
      return "bg-velora-sage dark:bg-velora-dk-sage";
  }
}

export default function NotificationsScreen() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<"ALL" | "UNREAD">("ALL");

  const notificationsQuery = useQuery({
    queryKey: ["notifications", filter],
    queryFn: ({ signal }) =>
      veloraApiClient.listNotifications(
        { status: filter === "UNREAD" ? "UNREAD" : undefined, page: 0, size: 30 },
        signal
      ),
  });

  const unreadQuery = useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: ({ signal }) => veloraApiClient.getUnreadNotificationCount(signal),
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      queryClient.invalidateQueries({ queryKey: ["insights"] }),
    ]);
  };

  const markReadMutation = useMutation({
    mutationFn: (id: string) => veloraApiClient.markNotificationRead(id),
    onSuccess: invalidate,
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => veloraApiClient.markAllNotificationsRead(),
    onSuccess: invalidate,
  });

  const dismissMutation = useMutation({
    mutationFn: (id: string) => veloraApiClient.dismissNotification(id),
    onSuccess: invalidate,
  });

  const evaluateMutation = useMutation({
    mutationFn: () => veloraApiClient.evaluateNotifications(),
    onSuccess: invalidate,
  });

  const items = notificationsQuery.data?.items ?? [];
  const unreadCount = unreadQuery.data?.unreadCount ?? 0;

  return (
    <SafeAreaView className="flex-1 bg-velora-canvas dark:bg-velora-dk-canvas">
      <ScrollView
        contentContainerClassName="px-5 py-4 gap-5"
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          title="Notifications"
          subtitle="Budget warnings, unusual spending & reminders"
        />

        <View className="flex-row gap-2">
          <View className="flex-1">
            <PrimaryButton
              label={evaluateMutation.isPending ? "Checking..." : "Check alerts"}
              variant="secondary"
              loading={evaluateMutation.isPending}
              onPress={() => evaluateMutation.mutate()}
            />
          </View>
          <View className="flex-1">
            <PrimaryButton
              label="Mark all read"
              variant="secondary"
              disabled={unreadCount === 0 || markAllReadMutation.isPending}
              onPress={() => markAllReadMutation.mutate()}
            />
          </View>
        </View>

        <View className="flex-row gap-5 border-b border-velora-border dark:border-velora-dk-border">
          {(["ALL", "UNREAD"] as const).map((tab) => {
            const active = filter === tab;
            return (
              <Pressable
                key={tab}
                onPress={() => setFilter(tab)}
                className={`pb-2.5 ${active ? "border-b-2 border-velora-sage dark:border-velora-dk-sage" : ""}`}
              >
                <Text
                  className={`text-xs ${
                    active
                      ? "font-semibold text-velora-ink dark:text-velora-dk-ink"
                      : "text-velora-ink-muted dark:text-velora-dk-ink-muted"
                  }`}
                >
                  {tab === "ALL" ? "All" : `Unread (${unreadCount})`}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {notificationsQuery.isPending ? (
          <View className="items-center py-12">
            <ActivityIndicator size="small" color="#5E7161" />
          </View>
        ) : notificationsQuery.isError ? (
          <View className="rounded-xl border border-velora-danger/30 bg-velora-danger-soft p-4 dark:bg-velora-dk-danger-soft">
            <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">
              Unable to load notifications right now.
            </Text>
          </View>
        ) : items.length === 0 ? (
          <Text className="py-10 text-center text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted">
            {filter === "UNREAD"
              ? "You're all caught up."
              : "No notifications yet. Budget warnings and upcoming reminders appear here."}
          </Text>
        ) : (
          <View className="divide-y divide-velora-border border-y border-velora-border dark:divide-velora-dk-border dark:border-velora-dk-border">
            {items.map((item) => {
              const isUnread = item.status === "UNREAD";
              return (
                <View key={item.id} className={`gap-2 py-4 ${isUnread ? "" : "opacity-75"}`}>
                  <View className="flex-row items-start gap-2.5">
                    <View
                      className={`mt-1.5 h-2 w-2 rounded-full ${
                        isUnread
                          ? severityDotClass(item.severity)
                          : "bg-velora-border-strong dark:bg-velora-dk-border-strong"
                      }`}
                    />
                    <View className="flex-1 gap-1">
                      <Text
                        className={`text-sm ${
                          isUnread
                            ? "font-semibold text-velora-ink dark:text-velora-dk-ink"
                            : "font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary"
                        }`}
                      >
                        {item.title}
                      </Text>
                      <Text className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                        {getNotificationTypeLabel(item.type)} ·{" "}
                        {formatRelativeTimestamp(item.createdAt)}
                      </Text>
                      <Text className="text-xs leading-4 text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                        {item.description}
                      </Text>
                    </View>
                  </View>

                  <View className="flex-row justify-end gap-4 pt-1">
                    {isUnread && (
                      <Pressable onPress={() => markReadMutation.mutate(item.id)}>
                        <Text className="text-xs font-medium text-velora-sage dark:text-velora-dk-sage">
                          Mark read
                        </Text>
                      </Pressable>
                    )}
                    <Pressable onPress={() => dismissMutation.mutate(item.id)}>
                      <Text className="text-xs font-medium text-velora-ink-muted dark:text-velora-dk-ink-muted">
                        Dismiss
                      </Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
