import { VeloraApiError } from "@velora/api-client";
import { extractFieldErrors, registerFormSchema } from "@velora/validation";
import { Link, router } from "expo-router";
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

export default function RegisterScreen() {
  const { register } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleRegister = async () => {
    setApiError(null);

    const parsed = registerFormSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      setFieldErrors(extractFieldErrors(parsed.error));
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      await register({
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        password: parsed.data.password,
      });
      router.replace("/");
    } catch (error) {
      if (error instanceof VeloraApiError) {
        if (error.details) {
          const mapped: Record<string, string> = {};
          for (const [key, messages] of Object.entries(error.details)) {
            if (messages[0]) mapped[key] = messages[0];
          }
          setFieldErrors(mapped);
        }
        setApiError(error.message);
      } else {
        setApiError("Unable to create your account right now.");
      }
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
          <View className="gap-6">
            <View className="gap-2 pt-4">
              <Text className="text-[28px] font-medium text-velora-ink dark:text-velora-dk-ink">
                Create account
              </Text>
              <Text className="text-sm leading-5 text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                One private account across web, Android, and iOS.
              </Text>
            </View>

            <View className="gap-4 rounded-xl border border-velora-border bg-velora-surface p-5 dark:border-velora-dk-border dark:bg-velora-dk-surface">
              {apiError && (
                <View className="rounded-lg border border-velora-danger/30 bg-velora-danger-soft px-3.5 py-2.5 dark:bg-velora-dk-danger-soft">
                  <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">
                    {apiError}
                  </Text>
                </View>
              )}

              <FormInput
                label="Full name"
                value={fullName}
                onChangeText={setFullName}
                placeholder="Aarav Sharma"
                autoCapitalize="words"
                error={fieldErrors.fullName}
              />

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
                placeholder="At least 8 characters"
                hint="8–72 characters, hashed with BCrypt."
                autoCapitalize="none"
                isPassword
                error={fieldErrors.password}
              />

              <FormInput
                label="Confirm password"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Re-enter your password"
                autoCapitalize="none"
                isPassword
                error={fieldErrors.confirmPassword}
              />

              <View className="pt-1">
                <PrimaryButton
                  label={isSubmitting ? "Creating account..." : "Create account"}
                  onPress={() => void handleRegister()}
                  loading={isSubmitting}
                />
              </View>
            </View>
          </View>

          <View className="flex-row items-center justify-center gap-1.5 pt-8">
            <Text className="text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted">
              Already have an account?
            </Text>
            <Link href="/login" asChild>
              <Pressable>
                <Text className="text-xs font-medium text-velora-sage dark:text-velora-dk-sage">
                  Sign in
                </Text>
              </Pressable>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
