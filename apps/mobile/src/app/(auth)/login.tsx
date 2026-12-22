import { VeloraApiError } from "@velora/api-client";
import type { DemoStatusResponse } from "@velora/shared-types";
import { VELORA_BRAND } from "@velora/shared-utils";
import { extractFieldErrors, loginSchema } from "@velora/validation";
import { Link, router } from "expo-router";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FormInput } from "@/components/FormInput";
import { PrimaryButton } from "@/components/PrimaryButton";
import { veloraApiClient } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function LoginScreen() {
  const { login, loginDemo, sessionNotice, clearSessionNotice } = useAuth();
  const { colorScheme, toggleColorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isStartingDemo, setIsStartingDemo] = useState(false);
  const [demoStatus, setDemoStatus] = useState<DemoStatusResponse | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    veloraApiClient
      .getDemoStatus(controller.signal)
      .then((status) => setDemoStatus(status))
      .catch(() => {
        // Silently omit demo section if backend is unavailable or disabled.
      });
    return () => controller.abort();
  }, []);

  const handleLogin = async () => {
    setApiError(null);
    clearSessionNotice();

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setFieldErrors(extractFieldErrors(parsed.error));
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      await login(parsed.data);
      router.replace("/");
    } catch (error) {
      setApiError(
        error instanceof VeloraApiError
          ? error.message
          : "Unable to sign in right now. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setApiError(null);
    clearSessionNotice();
    setFieldErrors({});
    setIsStartingDemo(true);
    try {
      await loginDemo();
      router.replace("/");
    } catch (error) {
      setApiError(
        error instanceof VeloraApiError
          ? error.message
          : "Unable to open the demo workspace right now. Please try again."
      );
    } finally {
      setIsStartingDemo(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-velora-canvas dark:bg-velora-dk-canvas">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="flex-grow justify-between px-6 py-6"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="gap-8">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2.5">
                <Image
                  source={require("../../../assets/images/icon.png")}
                  className="h-8 w-8 rounded-lg border border-velora-border dark:border-velora-dk-border"
                  accessibilityLabel="Velora logo"
                />
                <Text className="text-[16px] font-medium tracking-tight text-velora-ink dark:text-velora-dk-ink">
                  {VELORA_BRAND.name}
                </Text>
              </View>

              <Pressable
                onPress={toggleColorScheme}
                accessibilityRole="button"
                className="rounded-lg px-2.5 py-1.5"
              >
                <Text className="text-xs font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                  {isDark ? "Light" : "Dark"}
                </Text>
              </Pressable>
            </View>

            <View className="gap-2 pt-4">
              <Text className="text-[28px] font-medium text-velora-ink dark:text-velora-dk-ink">
                Welcome back
              </Text>
              <Text className="text-sm leading-5 text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                Sign in to access your unified Velora workspace.
              </Text>
            </View>

            <View className="gap-4 rounded-xl border border-velora-border bg-velora-surface p-5 dark:border-velora-dk-border dark:bg-velora-dk-surface">
              {sessionNotice && !apiError && (
                <View className="rounded-lg border border-velora-terracotta/30 bg-velora-terracotta-soft px-3.5 py-2.5 dark:bg-velora-dk-terracotta-soft">
                  <Text className="text-xs text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                    {sessionNotice}
                  </Text>
                </View>
              )}

              {apiError && (
                <View className="rounded-lg border border-velora-danger/30 bg-velora-danger-soft px-3.5 py-2.5 dark:bg-velora-dk-danger-soft">
                  <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">
                    {apiError}
                  </Text>
                </View>
              )}

              <FormInput
                label="Email address"
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                error={fieldErrors.email}
              />

              <FormInput
                label="Password"
                value={password}
                onChangeText={setPassword}
                placeholder="Enter your password"
                autoCapitalize="none"
                autoComplete="password"
                isPassword
                error={fieldErrors.password}
              />

              <View className="pt-1">
                <PrimaryButton
                  label={isSubmitting ? "Signing in..." : "Sign in"}
                  onPress={() => void handleLogin()}
                  loading={isSubmitting}
                />
              </View>
            </View>

            {demoStatus?.enabled && (
              <View className="gap-3 rounded-xl border border-velora-border bg-velora-subtle p-4 dark:border-velora-dk-border dark:bg-velora-dk-subtle">
                <View className="gap-1">
                  <Text className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink">
                    Just exploring?
                  </Text>
                  <Text className="text-xs leading-4 text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                    Open a read-only demo workspace with sample transactions, budgets, insights, and
                    AI previews.
                  </Text>
                  {demoStatus.email && (
                    <Text className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                      Demo account: {demoStatus.email}
                    </Text>
                  )}
                </View>
                <Pressable
                  onPress={() => void handleDemoLogin()}
                  disabled={isStartingDemo || isSubmitting}
                  accessibilityRole="button"
                  className="items-center justify-center rounded-lg border border-velora-border-strong bg-velora-surface px-4 py-2.5 dark:border-velora-dk-border-strong dark:bg-velora-dk-surface"
                >
                  <Text className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink">
                    {isStartingDemo ? "Opening demo..." : "Try live demo"}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>

          <View className="flex-row items-center justify-center gap-1.5 pt-8">
            <Text className="text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted">
              New to Velora?
            </Text>
            <Link href="/register" asChild>
              <Pressable>
                <Text className="text-xs font-medium text-velora-sage dark:text-velora-dk-sage">
                  Create account
                </Text>
              </Pressable>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
