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
    <SafeAreaView className="flex-1 bg-slate-50 dark:bg-velora-navy">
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
              <View className="flex-row items-center gap-3">
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-velora-teal dark:bg-velora-teal-light">
                  <Text className="text-lg font-bold text-white dark:text-velora-navy">V</Text>
                </View>
                <View>
                  <Text className="text-base font-semibold text-slate-900 dark:text-slate-50">
                    {VELORA_BRAND.name}
                  </Text>
                  <Text className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Personal Finance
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

            <View className="gap-2">
              <Text className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                Welcome back
              </Text>
              <Text className="text-sm leading-5 text-slate-600 dark:text-slate-400">
                Sign in to access your unified Velora profile securely on mobile.
              </Text>
            </View>

            <View className="gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-velora-charcoal">
              {sessionNotice && !apiError && (
                <View className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 dark:border-amber-500/30 dark:bg-amber-500/10">
                  <Text className="text-xs font-medium text-amber-800 dark:text-amber-300">
                    {sessionNotice}
                  </Text>
                </View>
              )}

              {apiError && (
                <View className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 dark:border-red-500/30 dark:bg-red-500/10">
                  <Text className="text-xs font-medium text-red-700 dark:text-red-300">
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

          <View className="flex-row items-center justify-center gap-1 pt-8">
            <Text className="text-xs text-slate-600 dark:text-slate-400">New to Velora?</Text>
            <Link href="/register" asChild>
              <Pressable>
                <Text className="text-xs font-semibold text-velora-teal dark:text-velora-teal-light">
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
