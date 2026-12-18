import { useQuery } from "@tanstack/react-query";
import {
  VELORA_BRAND,
  formatDisplayDate,
  formatUtcTimestamp,
  getInitials,
} from "@velora/shared-utils";
import { router } from "expo-router";
import { useColorScheme } from "nativewind";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PrimaryButton } from "@/components/PrimaryButton";
import { veloraApiClient } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function AuthenticatedHomeScreen() {
  const { user, logout } = useAuth();
  const { colorScheme, toggleColorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";

  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["system-health"],
    queryFn: ({ signal }) => veloraApiClient.getHealth(signal),
    retry: 1,
  });

  const isHealthy = data?.status === "UP" && data.database.status === "UP";
  const firstName = user?.fullName.split(/\s+/)[0] ?? "there";

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50 dark:bg-velora-navy">
      <ScrollView
        contentContainerClassName="px-6 py-6 gap-5"
        showsVerticalScrollIndicator={false}
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-3">
            <View className="h-10 w-10 items-center justify-center rounded-full bg-velora-teal dark:bg-velora-teal-light">
              <Text className="text-sm font-bold text-white dark:text-velora-navy">
                {getInitials(user?.fullName ?? "Velora")}
              </Text>
            </View>
            <View>
              <Text className="text-xs text-slate-500 dark:text-slate-400">
                {VELORA_BRAND.name}
              </Text>
              <Text className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Hi, {firstName}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={toggleColorScheme}
            accessibilityRole="button"
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-velora-charcoal"
          >
            <Text className="text-xs font-medium text-slate-700 dark:text-slate-200">
              {isDark ? "Light" : "Dark"}
            </Text>
          </Pressable>
        </View>

        <View className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-velora-charcoal">
          <View className="flex-row items-center justify-between">
            <Text className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-300">
              Authenticated Account
            </Text>
            <View className="rounded-full bg-emerald-500/10 px-2.5 py-0.5">
              <Text className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                {user?.accountStatus ?? "ACTIVE"}
              </Text>
            </View>
          </View>

          <Text className="mt-3 text-lg font-semibold text-slate-900 dark:text-slate-50">
            {user?.fullName}
          </Text>
          <Text className="text-xs text-slate-500 dark:text-slate-400">{user?.email}</Text>

          <View className="mt-4 flex-row gap-3">
            <View className="flex-1 rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-velora-navy">
              <Text className="text-[11px] text-slate-500 dark:text-slate-400">Currency</Text>
              <Text className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-50">
                {user?.preferences.preferredCurrency}
              </Text>
            </View>
            <View className="flex-1 rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-velora-navy">
              <Text className="text-[11px] text-slate-500 dark:text-slate-400">Timezone</Text>
              <Text
                className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-50"
                numberOfLines={1}
              >
                {user?.preferences.timezone}
              </Text>
            </View>
          </View>

          {user && (
            <Text className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
              Member since {formatDisplayDate(user.createdAt)}
            </Text>
          )}
        </View>

        <View className="gap-3">
          <PrimaryButton
            label="Profile & Preferences"
            onPress={() => router.push("/profile")}
          />
          <PrimaryButton
            label="Sign out"
            variant="secondary"
            onPress={() => void handleLogout()}
          />
        </View>

        <View className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-velora-charcoal">
          <View className="flex-row items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <Text className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Platform Connection
            </Text>
            <Pressable
              onPress={() => void refetch()}
              disabled={isFetching}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 dark:border-slate-700 dark:bg-velora-slate"
            >
              <Text className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
                {isFetching ? "Checking..." : "Retry"}
              </Text>
            </Pressable>
          </View>

          <View className="mt-3 gap-2">
            <View className="flex-row items-center justify-between">
              <Text className="text-xs text-slate-600 dark:text-slate-400">Backend &amp; DB</Text>
              <Text
                className={`text-xs font-semibold ${
                  isPending
                    ? "text-slate-500"
                    : isHealthy
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {isPending ? "Checking..." : isHealthy ? "Connected" : "Offline"}
              </Text>
            </View>
            <Text className="text-[11px] text-slate-500 dark:text-slate-400">
              {data
                ? `${data.database.engine} · ${formatUtcTimestamp(data.timestamp)}`
                : isError
                  ? error instanceof Error
                    ? error.message
                    : "Unable to reach backend."
                  : veloraApiClient.baseUrl}
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
