import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "nativewind";
import { useEffect } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "@/lib/auth";

import "../global.css";

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

function RootNavigator() {
  const { status } = useAuth();

  useEffect(() => {
    if (status !== "loading") {
      void SplashScreen.hideAsync();
    }
  }, [status]);

  if (status === "loading") {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-slate-50 dark:bg-velora-navy">
        <View className="items-center gap-3">
          <View className="h-12 w-12 items-center justify-center rounded-2xl bg-velora-teal dark:bg-velora-teal-light">
            <Text className="text-xl font-bold text-white dark:text-velora-navy">V</Text>
          </View>
          <ActivityIndicator size="small" color="#0D9488" />
          <Text className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Restoring your session...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}

export default function RootLayout() {
  const { colorScheme } = useColorScheme();

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
        <RootNavigator />
      </AuthProvider>
    </QueryClientProvider>
  );
}
