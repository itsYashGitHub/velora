import { Redirect, Stack } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";

export default function AppLayout() {
  const { status, isDemo, unauthRedirect, logout } = useAuth();

  if (status === "unauthenticated") {
    return <Redirect href={unauthRedirect} />;
  }

  return (
    <View className="flex-1 bg-velora-canvas dark:bg-velora-dk-canvas">
      {isDemo && (
        <SafeAreaView
          edges={["top"]}
          className="border-b border-velora-border bg-velora-subtle dark:border-velora-dk-border dark:bg-velora-dk-subtle"
        >
          <View className="flex-row items-center justify-between gap-3 px-4 py-2">
            <Text className="flex-1 text-[11px] text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
              Demo mode (read-only) — sample preview
            </Text>
            <Pressable
              onPress={() => void logout("/register")}
              accessibilityRole="button"
            >
              <Text className="text-[11px] font-medium text-velora-sage dark:text-velora-dk-sage">
                Sign up
              </Text>
            </Pressable>
          </View>
        </SafeAreaView>
      )}
      <Stack screenOptions={{ headerShown: false }} />
    </View>
  );
}
