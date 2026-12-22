import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { VeloraApiError } from "@velora/api-client";
import { COMMON_CURRENCIES, COMMON_TIMEZONES, getTodayIsoDate } from "@velora/shared-utils";
import {
  createFinancialProfileSchema,
  extractFieldErrors,
  updateProfileSchema,
} from "@velora/validation";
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
import { ScreenHeader } from "@/components/ScreenHeader";
import { veloraApiClient } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function ProfileScreen() {
  const { user, updateProfile } = useAuth();
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [preferredCurrency, setPreferredCurrency] = useState(
    user?.preferences.preferredCurrency ?? "INR"
  );
  const [timezone, setTimezone] = useState(user?.preferences.timezone ?? "Asia/Kolkata");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [openingBalance, setOpeningBalance] = useState("");
  const [openingBalanceDate, setOpeningBalanceDate] = useState(getTodayIsoDate());
  const [lowBalanceThreshold, setLowBalanceThreshold] = useState("");
  const [financeErrors, setFinanceErrors] = useState<Record<string, string>>({});
  const [financeApiError, setFinanceApiError] = useState<string | null>(null);
  const [financeSuccess, setFinanceSuccess] = useState<string | null>(null);
  const [isSavingFinance, setIsSavingFinance] = useState(false);

  const balanceQuery = useQuery({
    queryKey: ["balance-summary"],
    queryFn: ({ signal }) => veloraApiClient.getBalanceSummary(signal),
  });

  const financialProfileQuery = useQuery({
    queryKey: ["financial-profile"],
    queryFn: ({ signal }) => veloraApiClient.getFinancialProfile(signal),
    enabled: Boolean(balanceQuery.data?.configured),
    retry: 0,
  });

  useEffect(() => {
    if (balanceQuery.data?.configured) {
      setOpeningBalance(balanceQuery.data.openingBalance);
      if (balanceQuery.data.openingBalanceDate) {
        setOpeningBalanceDate(balanceQuery.data.openingBalanceDate);
      }
    }
  }, [balanceQuery.data]);

  useEffect(() => {
    if (financialProfileQuery.data) {
      setLowBalanceThreshold(financialProfileQuery.data.lowBalanceThreshold ?? "");
    }
  }, [financialProfileQuery.data]);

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
      await queryClient.invalidateQueries({ queryKey: ["balance-summary"] });
      setSuccessMessage("Preferences updated.");
    } catch (error) {
      setApiError(
        error instanceof VeloraApiError ? error.message : "Unable to save changes right now."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveOpeningBalance = async () => {
    setFinanceApiError(null);
    setFinanceSuccess(null);

    const trimmedThreshold = lowBalanceThreshold.trim();
    const parsed = createFinancialProfileSchema.safeParse({
      openingBalance,
      openingBalanceDate,
      lowBalanceThreshold: trimmedThreshold.length > 0 ? trimmedThreshold : undefined,
    });
    if (!parsed.success) {
      setFinanceErrors(extractFieldErrors(parsed.error));
      return;
    }

    setFinanceErrors({});
    setIsSavingFinance(true);
    try {
      if (balanceQuery.data?.configured) {
        await veloraApiClient.updateFinancialProfile({
          openingBalance: parsed.data.openingBalance,
          openingBalanceDate: parsed.data.openingBalanceDate,
          ...(trimmedThreshold.length > 0
            ? { lowBalanceThreshold: parsed.data.lowBalanceThreshold }
            : { clearLowBalanceThreshold: true }),
        });
        setFinanceSuccess("Opening balance and alert threshold updated.");
      } else {
        await veloraApiClient.createFinancialProfile(parsed.data);
        setFinanceSuccess("Opening balance saved.");
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["balance-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["financial-profile"] }),
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
        queryClient.invalidateQueries({ queryKey: ["insights"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      ]);
    } catch (error) {
      setFinanceApiError(
        error instanceof VeloraApiError ? error.message : "Unable to save opening balance."
      );
    } finally {
      setIsSavingFinance(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-velora-canvas dark:bg-velora-dk-canvas">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="px-5 py-4 gap-5"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <ScreenHeader title="Profile" />

          <View className="gap-4 rounded-xl border border-velora-border bg-velora-surface p-5 dark:border-velora-dk-border dark:bg-velora-dk-surface">
            {apiError && (
              <View className="rounded-lg border border-velora-danger/30 bg-velora-danger-soft px-3.5 py-2.5 dark:bg-velora-dk-danger-soft">
                <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">
                  {apiError}
                </Text>
              </View>
            )}
            {successMessage && (
              <View className="rounded-lg border border-velora-sage/30 bg-velora-sage-soft px-3.5 py-2.5 dark:bg-velora-dk-sage-soft">
                <Text className="text-xs text-velora-positive dark:text-velora-dk-positive">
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
              <Text className="text-xs font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                Preferred currency
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {COMMON_CURRENCIES.map((item) => (
                  <Pressable
                    key={item.code}
                    onPress={() => setPreferredCurrency(item.code)}
                    className={`rounded-lg border px-3 py-2 ${
                      preferredCurrency === item.code
                        ? "border-velora-sage bg-velora-sage-soft dark:border-velora-dk-sage dark:bg-velora-dk-sage-soft"
                        : "border-velora-border bg-velora-canvas dark:border-velora-dk-border dark:bg-velora-dk-canvas"
                    }`}
                  >
                    <Text className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink">
                      {item.code}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View className="gap-2">
              <Text className="text-xs font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                Timezone
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {COMMON_TIMEZONES.map((tz) => (
                  <Pressable
                    key={tz}
                    onPress={() => setTimezone(tz)}
                    className={`rounded-lg border px-3 py-2 ${
                      timezone === tz
                        ? "border-velora-sage bg-velora-sage-soft dark:border-velora-dk-sage dark:bg-velora-dk-sage-soft"
                        : "border-velora-border bg-velora-canvas dark:border-velora-dk-border dark:bg-velora-dk-canvas"
                    }`}
                  >
                    <Text className="text-xs text-velora-ink dark:text-velora-dk-ink">{tz}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <PrimaryButton
              label={isSubmitting ? "Saving..." : "Save changes"}
              onPress={() => void handleSave()}
              loading={isSubmitting}
            />
          </View>

          <View className="gap-4 rounded-xl border border-velora-border bg-velora-surface p-5 dark:border-velora-dk-border dark:bg-velora-dk-surface">
            <View className="gap-1">
              <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
                Opening balance
              </Text>
              <Text className="text-xs leading-4 text-velora-ink-muted dark:text-velora-dk-ink-muted">
                Entries dated before this date stay in history but are excluded from your tracked
                balance.
              </Text>
            </View>

            {financeApiError && (
              <View className="rounded-lg border border-velora-danger/30 bg-velora-danger-soft px-3.5 py-2.5 dark:bg-velora-dk-danger-soft">
                <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">
                  {financeApiError}
                </Text>
              </View>
            )}
            {financeSuccess && (
              <View className="rounded-lg border border-velora-sage/30 bg-velora-sage-soft px-3.5 py-2.5 dark:bg-velora-dk-sage-soft">
                <Text className="text-xs text-velora-positive dark:text-velora-dk-positive">
                  {financeSuccess}
                </Text>
              </View>
            )}

            <FormInput
              label={`Opening balance (${preferredCurrency})`}
              keyboardType="decimal-pad"
              placeholder="20000.00"
              value={openingBalance}
              onChangeText={setOpeningBalance}
              error={financeErrors.openingBalance}
            />
            <FormInput
              label="Opening balance date (YYYY-MM-DD)"
              placeholder="2026-12-21"
              value={openingBalanceDate}
              onChangeText={setOpeningBalanceDate}
              error={financeErrors.openingBalanceDate}
            />
            <FormInput
              label={`Low balance alert threshold (${preferredCurrency}, optional)`}
              keyboardType="decimal-pad"
              placeholder="Leave blank to disable"
              value={lowBalanceThreshold}
              onChangeText={setLowBalanceThreshold}
              error={financeErrors.lowBalanceThreshold}
              hint="Notifies you if your estimated tracked balance drops below this figure."
            />
            <PrimaryButton
              label={
                isSavingFinance
                  ? "Saving..."
                  : balanceQuery.data?.configured
                    ? "Update opening balance"
                    : "Save opening balance"
              }
              loading={isSavingFinance}
              onPress={() => void handleSaveOpeningBalance()}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
