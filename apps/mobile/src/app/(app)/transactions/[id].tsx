import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { VeloraApiError } from "@velora/api-client";
import type { PaymentMethod, TransactionType } from "@velora/shared-types";
import {
  PAYMENT_METHODS,
  formatCurrencyAmount,
  formatShortDate,
  getPaymentMethodLabel,
  getRecurringSourceLabel,
} from "@velora/shared-utils";
import { createTransactionSchema, extractFieldErrors } from "@velora/validation";
import { router, useLocalSearchParams } from "expo-router";
import {
  ActivityIndicator,
  Alert,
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

export default function TransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const currency = user?.preferences.preferredCurrency ?? "INR";
  const submittingRef = useRef(false);

  const [isEditing, setIsEditing] = useState(false);
  const [type, setType] = useState<TransactionType>("EXPENSE");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("UPI");
  const [merchantOrPayee, setMerchantOrPayee] = useState("");
  const [transactionDate, setTransactionDate] = useState("");
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const txQuery = useQuery({
    queryKey: ["transaction", id],
    queryFn: ({ signal }) => veloraApiClient.getTransaction(String(id), signal),
    enabled: Boolean(id),
  });
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: ({ signal }) => veloraApiClient.listCategories(undefined, signal),
    enabled: isEditing,
  });

  const tx = txQuery.data;

  useEffect(() => {
    if (!tx) return;
    setType(tx.type);
    setAmount(tx.amount);
    setDescription(tx.description);
    setCategoryId(tx.categoryId);
    setPaymentMethod(tx.paymentMethod);
    setMerchantOrPayee(tx.merchantOrPayee ?? "");
    setTransactionDate(tx.transactionDate);
    setNotes(tx.notes ?? "");
  }, [tx]);

  const filteredCategories = useMemo(
    () => (categoriesQuery.data ?? []).filter((cat) => cat.type === type),
    [categoriesQuery.data, type]
  );

  useEffect(() => {
    if (!isEditing || filteredCategories.length === 0) return;
    if (!filteredCategories.some((cat) => cat.id === categoryId)) {
      setCategoryId(filteredCategories[0].id);
    }
  }, [isEditing, filteredCategories, categoryId]);

  const deleteMutation = useMutation({
    mutationFn: () => veloraApiClient.deleteTransaction(String(id)),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
        queryClient.invalidateQueries({ queryKey: ["balance-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["analytics"] }),
        queryClient.invalidateQueries({ queryKey: ["budgets"] }),
        queryClient.invalidateQueries({ queryKey: ["insights"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      ]);
      router.back();
    },
    onError: (error) => {
      setApiError(
        error instanceof VeloraApiError ? error.message : "Unable to delete transaction."
      );
    },
  });

  const handleSave = async () => {
    if (!tx || submittingRef.current || isSaving) return;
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
    setIsSaving(true);
    try {
      await veloraApiClient.updateTransaction(tx.id, {
        ...parsed.data,
        merchantOrPayee: merchantOrPayee.trim(),
        notes: notes.trim(),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["transaction", id] }),
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
        queryClient.invalidateQueries({ queryKey: ["balance-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["analytics"] }),
        queryClient.invalidateQueries({ queryKey: ["budgets"] }),
        queryClient.invalidateQueries({ queryKey: ["insights"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      ]);
      setIsEditing(false);
    } catch (error) {
      setApiError(
        error instanceof VeloraApiError ? error.message : "Unable to update transaction."
      );
    } finally {
      submittingRef.current = false;
      setIsSaving(false);
    }
  };

  const confirmDelete = () => {
    if (!tx) return;
    Alert.alert(
      "Delete transaction?",
      `Remove "${tx.description}" (${formatCurrencyAmount(tx.amount, currency)}) and recalculate your tracked balance?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => deleteMutation.mutate() },
      ]
    );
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
          <ScreenHeader title={isEditing ? "Edit entry" : "Details"} />

          {txQuery.isPending ? (
            <View className="items-center py-12">
              <ActivityIndicator size="small" color="#5E7161" />
            </View>
          ) : txQuery.isError || !tx ? (
            <View className="rounded-xl border border-velora-danger/30 bg-velora-danger-soft p-4 dark:bg-velora-dk-danger-soft">
              <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">
                Transaction not found.
              </Text>
            </View>
          ) : !isEditing ? (
            <View className="gap-5">
              {apiError && (
                <View className="rounded-lg border border-velora-danger/30 bg-velora-danger-soft px-3.5 py-2.5 dark:bg-velora-dk-danger-soft">
                  <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">
                    {apiError}
                  </Text>
                </View>
              )}

              <View className="gap-1.5 border-b border-velora-border pb-5 dark:border-velora-dk-border">
                <Text className="text-xs uppercase tracking-wider text-velora-ink-muted dark:text-velora-dk-ink-muted">
                  {tx.type === "INCOME" ? "Income" : "Expense"}
                </Text>
                <Text
                  style={{ fontVariant: ["tabular-nums"] }}
                  className={`text-3xl font-medium ${
                    tx.type === "INCOME"
                      ? "text-velora-positive dark:text-velora-dk-positive"
                      : "text-velora-ink dark:text-velora-dk-ink"
                  }`}
                >
                  {tx.type === "INCOME" ? "+" : "−"}
                  {formatCurrencyAmount(tx.amount, currency)}
                </Text>
                <Text className="pt-1 text-base font-medium text-velora-ink dark:text-velora-dk-ink">
                  {tx.description}
                </Text>
                {tx.isRecurring && tx.recurringSourceType && (
                  <Text className="pt-1 text-xs font-medium text-velora-sage dark:text-velora-dk-sage">
                    Auto-recorded · {getRecurringSourceLabel(tx.recurringSourceType)}
                  </Text>
                )}
              </View>

              <View className="divide-y divide-velora-border border-b border-velora-border dark:divide-velora-dk-border dark:border-velora-dk-border">
                <DetailRow label="Category" value={tx.categoryName} />
                <DetailRow label="Payment method" value={getPaymentMethodLabel(tx.paymentMethod)} />
                <DetailRow label="Date" value={formatShortDate(tx.transactionDate)} />
                {tx.merchantOrPayee && (
                  <DetailRow label="Merchant / Payee" value={tx.merchantOrPayee} />
                )}
                {tx.notes && <DetailRow label="Notes" value={tx.notes} />}
              </View>

              <View className="gap-2.5 pt-2">
                <PrimaryButton label="Edit entry" onPress={() => setIsEditing(true)} />
                <PrimaryButton
                  label={deleteMutation.isPending ? "Deleting..." : "Delete entry"}
                  variant="danger"
                  loading={deleteMutation.isPending}
                  onPress={confirmDelete}
                />
              </View>
            </View>
          ) : (
            <View className="gap-4 rounded-xl border border-velora-border bg-velora-surface p-5 dark:border-velora-dk-border dark:bg-velora-dk-surface">
              {apiError && (
                <View className="rounded-lg border border-velora-danger/30 bg-velora-danger-soft px-3.5 py-2.5 dark:bg-velora-dk-danger-soft">
                  <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">
                    {apiError}
                  </Text>
                </View>
              )}

              <View className="flex-row rounded-lg bg-velora-subtle p-1 dark:bg-velora-dk-subtle">
                {(["EXPENSE", "INCOME"] as const).map((option) => (
                  <Pressable
                    key={option}
                    onPress={() => setType(option)}
                    className={`flex-1 items-center rounded-md py-2 ${
                      type === option ? "bg-velora-surface dark:bg-velora-dk-surface" : ""
                    }`}
                  >
                    <Text className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink">
                      {option === "INCOME" ? "Income" : "Expense"}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <FormInput
                label={`Amount (${currency})`}
                keyboardType="decimal-pad"
                value={amount}
                onChangeText={setAmount}
                error={fieldErrors.amount}
              />
              <FormInput
                label="Description"
                value={description}
                onChangeText={setDescription}
                error={fieldErrors.description}
              />
              <FormInput
                label="Date (YYYY-MM-DD)"
                value={transactionDate}
                onChangeText={setTransactionDate}
                error={fieldErrors.transactionDate}
              />
              <View className="flex-row flex-wrap gap-2">
                {filteredCategories.map((cat) => (
                  <Pressable
                    key={cat.id}
                    onPress={() => setCategoryId(cat.id)}
                    className={`rounded-lg border px-3 py-2 ${
                      categoryId === cat.id
                        ? "border-velora-sage bg-velora-sage-soft dark:border-velora-dk-sage dark:bg-velora-dk-sage-soft"
                        : "border-velora-border dark:border-velora-dk-border"
                    }`}
                  >
                    <Text className="text-xs text-velora-ink dark:text-velora-dk-ink">
                      {cat.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View className="flex-row flex-wrap gap-2">
                {PAYMENT_METHODS.map((method) => (
                  <Pressable
                    key={method.value}
                    onPress={() => setPaymentMethod(method.value)}
                    className={`rounded-lg border px-3 py-2 ${
                      paymentMethod === method.value
                        ? "border-velora-sage bg-velora-sage-soft dark:border-velora-dk-sage dark:bg-velora-dk-sage-soft"
                        : "border-velora-border dark:border-velora-dk-border"
                    }`}
                  >
                    <Text className="text-xs text-velora-ink dark:text-velora-dk-ink">
                      {method.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <FormInput
                label="Merchant or payee (optional)"
                value={merchantOrPayee}
                onChangeText={setMerchantOrPayee}
              />
              <FormInput label="Notes (optional)" value={notes} onChangeText={setNotes} />

              <PrimaryButton
                label={isSaving ? "Saving..." : "Save changes"}
                loading={isSaving}
                onPress={() => void handleSave()}
              />
              <PrimaryButton
                label="Cancel"
                variant="secondary"
                disabled={isSaving}
                onPress={() => {
                  setIsEditing(false);
                  setApiError(null);
                  setFieldErrors({});
                }}
              />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-start justify-between gap-4 py-3">
      <Text className="text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted">{label}</Text>
      <Text className="flex-1 text-right text-xs font-medium text-velora-ink dark:text-velora-dk-ink">
        {value}
      </Text>
    </View>
  );
}
