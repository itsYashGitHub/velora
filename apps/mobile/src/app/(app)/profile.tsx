import { VeloraApiError } from "@velora/api-client";
import { COMMON_CURRENCIES, COMMON_TIMEZONES } from "@velora/shared-utils";
import { extractFieldErrors, updateProfileSchema } from "@velora/validation";
import { router } from "expo-router";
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

export default function ProfileScreen() {
  const { user, updateProfile } = useAuth();

  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [preferredCurrency, setPreferredCurrency] = useState(
    user?.preferences.preferredCurrency ?? "INR"
  );
  const [timezone, setTimezone] = useState(user?.preferences.timezone ?? "Asia/Kolkata");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSave = async () => {
    setApiError(null);
    setSuccessMessage(null);

    const parsed = updateProfileSchema.safeParse({
      fullName,
      preferredCurrency,
      timezone,
    });
    if (!parsed.success) {
      setFieldErrors(extractFieldErrors(parsed.error));
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      await updateProfile(parsed.data);
      setSuccessMessage("Profile preferences updated.");
    } catch (error) {
      setApiError(
        error instanceof VeloraApiError
          ? error.message
          : "Unable to save changes right now."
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
          contentContainerClassName="px-6 py-6 gap-5"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="flex-row items-center justify-between">
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-velora-charcoal"
            >
              <Text className="text-xs font-medium text-slate-700 dark:text-slate-200">Back</Text>
            </Pressable>
            <Text className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              Profile &amp; Preferences
            </Text>
            <View className="w-12" />
          </View>

          <View className="gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-velora-charcoal">
            {apiError && (
              <View className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 dark:border-red-500/30 dark:bg-red-500/10">
                <Text className="text-xs font-medium text-red-700 dark:text-red-300">
                  {apiError}
                </Text>
              </View>
            )}

            {successMessage && (
              <View className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                <Text className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  {successMessage}
                </Text>
              </View>
            )}

            <FormInput
              label="Full name"
              value={fullName}
              onChangeText={setFullName}
              error={fieldErrors.fullName}
            />

            <FormInput
              label="Email address"
              value={user?.email ?? ""}
              editable={false}
              hint="Normalized account identifier."
            />

            <View className="gap-2">
              <Text className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Preferred currency
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {COMMON_CURRENCIES.map((item) => {
                  const selected = preferredCurrency === item.code;
                  return (
                    <Pressable
                      key={item.code}
                      onPress={() => setPreferredCurrency(item.code)}
                      className={`rounded-xl border px-3 py-2 ${
                        selected
                          ? "border-velora-teal bg-teal-500/10 dark:border-velora-teal-light dark:bg-teal-400/15"
                          : "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-velora-navy"
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          selected
                            ? "text-teal-700 dark:text-teal-300"
                            : "text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {item.code}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="gap-2">
              <Text className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Timezone
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {COMMON_TIMEZONES.map((tz) => {
                  const selected = timezone === tz;
                  return (
                    <Pressable
                      key={tz}
                      onPress={() => setTimezone(tz)}
                      className={`rounded-xl border px-3 py-2 ${
                        selected
                          ? "border-velora-teal bg-teal-500/10 dark:border-velora-teal-light dark:bg-teal-400/15"
                          : "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-velora-navy"
                      }`}
                    >
                      <Text
                        className={`text-xs font-medium ${
                          selected
                            ? "text-teal-700 dark:text-teal-300"
                            : "text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {tz}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="pt-2">
              <PrimaryButton
                label={isSubmitting ? "Saving..." : "Save changes"}
                onPress={() => void handleSave()}
                loading={isSubmitting}
              />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
