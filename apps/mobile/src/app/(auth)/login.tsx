import { VeloraApiError } from "@velora/api-client";
import { VELORA_BRAND } from "@velora/shared-utils";
import { extractFieldErrors, loginSchema } from "@velora/validation";
import { Link, router } from "expo-router";
import { useColorScheme } from "nativewind";
import { useState } from "react";
import {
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
import { useAuth } from "@/lib/auth";

export default function LoginScreen() {
  const { login, sessionNotice, clearSessionNotice } = useAuth();
  const { colorScheme, toggleColorScheme } = useColorScheme();
  const isDark = colorScheme === "dark";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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
                <View className="h-8 w-8 items-center justify-center rounded-md bg-velora-sage dark:bg-velora-dk-sage">
                  <Text className="text-sm font-semibold text-white dark:text-velora-dk-canvas">
                    V
                  </Text>
                </View>
                <Text className="text-[16px] font-semibold text-velora-ink dark:text-velora-dk-ink">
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
