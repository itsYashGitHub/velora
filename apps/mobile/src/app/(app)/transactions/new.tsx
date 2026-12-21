import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { VeloraApiError } from "@velora/api-client";
import type { PaymentMethod, TransactionType } from "@velora/shared-types";
import { PAYMENT_METHODS, getTodayIsoDate } from "@velora/shared-utils";
import { createTransactionSchema, extractFieldErrors } from "@velora/validation";
import { router } from "expo-router";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FormInput } from "@/components/FormInput";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ScreenHeader } from "@/components/ScreenHeader";
import { veloraApiClient } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function NewTransactionScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const currency = user?.preferences.preferredCurrency ?? "INR";
  const submittingRef = useRef(false);

  const [type, setType] = useState<TransactionType>("EXPENSE");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("UPI");
  const [merchantOrPayee, setMerchantOrPayee] = useState("");
  const [transactionDate, setTransactionDate] = useState(getTodayIsoDate());
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: ({ signal }) => veloraApiClient.listCategories(undefined, signal),
  });

  const filteredCategories = useMemo(
    () => (categoriesQuery.data ?? []).filter((cat) => cat.type === type),
    [categoriesQuery.data, type]
  );

  useEffect(() => {
    if (filteredCategories.length === 0) return;
    if (!filteredCategories.some((cat) => cat.id === categoryId)) {
      setCategoryId(filteredCategories[0].id);
    }
  }, [filteredCategories, categoryId]);

  const handleSubmit = async () => {
    if (submittingRef.current || isSubmitting) return;
    setApiError(null);

    const parsed = createTransactionSchema.safeParse({
      type,
      amount,
      description,
      categoryId,
      paymentMethod,
      merchantOrPayee: merchantOrPayee.trim() || undefined,
      transactionDate,
      notes: notes.trim() || undefined,
    });
    if (!parsed.success) {
      setFieldErrors(extractFieldErrors(parsed.error));
      return;
    }

    setFieldErrors({});
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await veloraApiClient.createTransaction(parsed.data);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
        queryClient.invalidateQueries({ queryKey: ["balance-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["analytics"] }),
        queryClient.invalidateQueries({ queryKey: ["budgets"] }),
      ]);
      router.back();
    } catch (error) {
      setApiError(
        error instanceof VeloraApiError
          ? error.message
          : "Unable to save this transaction right now."
      );
    } finally {
      submittingRef.current = false;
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
          contentContainerClassName="px-5 py-4 gap-5"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <ScreenHeader title="Add transaction" backLabel="Cancel" />

          {apiError && (
            <View className="rounded-lg border border-velora-danger/30 bg-velora-danger-soft px-3.5 py-2.5 dark:bg-velora-dk-danger-soft">
              <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">
                {apiError}
              </Text>
            </View>
          )}

          <View className="flex-row rounded-lg bg-velora-subtle p-1 dark:bg-velora-dk-subtle">
            {(["EXPENSE", "INCOME"] as const).map((option) => {
              const active = type === option;
              return (
                <Pressable
                  key={option}
                  onPress={() => setType(option)}
                  className={`flex-1 items-center rounded-md py-2.5 ${
                    active ? "bg-velora-surface dark:bg-velora-dk-surface" : ""
                  }`}
                >
                  <Text
                    className={`text-xs font-medium ${
                      active
                        ? option === "INCOME"
                          ? "text-velora-positive dark:text-velora-dk-positive"
                          : "text-velora-terracotta dark:text-velora-dk-terracotta"
                        : "text-velora-ink-muted dark:text-velora-dk-ink-muted"
                    }`}
                  >
                    {option === "INCOME" ? "Income" : "Expense"}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View className="gap-4 rounded-xl border border-velora-border bg-velora-surface p-5 dark:border-velora-dk-border dark:bg-velora-dk-surface">
            <FormInput
              label={`Amount (${currency})`}
              placeholder="0.00"
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={setAmount}
              error={fieldErrors.amount}
            />
            <FormInput
              label="Description"
              placeholder={type === "INCOME" ? "Monthly salary" : "Grocery run"}
              value={description}
              onChangeText={setDescription}
              error={fieldErrors.description}
            />
            <FormInput
              label="Date (YYYY-MM-DD)"
              placeholder="2026-12-21"
              value={transactionDate}
              onChangeText={setTransactionDate}
              error={fieldErrors.transactionDate}
            />

            <View className="gap-2">
              <Text className="text-xs font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                Category
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {filteredCategories.map((cat) => {
                  const selected = categoryId === cat.id;
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => setCategoryId(cat.id)}
                      className={`rounded-lg border px-3 py-2 ${
                        selected
                          ? "border-velora-sage bg-velora-sage-soft dark:border-velora-dk-sage dark:bg-velora-dk-sage-soft"
                          : "border-velora-border bg-velora-canvas dark:border-velora-dk-border dark:bg-velora-dk-canvas"
                      }`}
                    >
                      <Text className="text-xs text-velora-ink dark:text-velora-dk-ink">
                        {cat.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="gap-2">
              <Text className="text-xs font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                Payment method
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {PAYMENT_METHODS.map((method) => {
                  const selected = paymentMethod === method.value;
                  return (
                    <Pressable
                      key={method.value}
                      onPress={() => setPaymentMethod(method.value)}
                      className={`rounded-lg border px-3 py-2 ${
                        selected
                          ? "border-velora-sage bg-velora-sage-soft dark:border-velora-dk-sage dark:bg-velora-dk-sage-soft"
                          : "border-velora-border bg-velora-canvas dark:border-velora-dk-border dark:bg-velora-dk-canvas"
                      }`}
                    >
                      <Text className="text-xs text-velora-ink dark:text-velora-dk-ink">
                        {method.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {type === "EXPENSE" && paymentMethod === "CREDIT_CARD" && (
              <View className="rounded-lg border border-velora-terracotta/30 bg-velora-terracotta-soft px-3.5 py-2.5 dark:bg-velora-dk-terracotta-soft">
                <Text className="text-[11px] leading-4 text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                  Credit-card purchases reduce your tracked balance immediately. Avoid recording
                  the later bill repayment as another expense.
                </Text>
              </View>
            )}

            <FormInput
              label="Merchant or payee (optional)"
              placeholder={type === "INCOME" ? "Employer" : "Swiggy"}
              value={merchantOrPayee}
              onChangeText={setMerchantOrPayee}
            />
            <FormInput
              label="Notes (optional)"
              placeholder="Extra details"
              value={notes}
              onChangeText={setNotes}
            />

            <View className="pt-1">
              <PrimaryButton
                label={
                  isSubmitting ? "Saving..." : type === "INCOME" ? "Add income" : "Add expense"
                }
                loading={isSubmitting}
                onPress={() => void handleSubmit()}
              />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
