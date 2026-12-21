import { useMemo, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { VeloraApiError } from "@velora/api-client";
import type { PaymentMethod, TransactionType } from "@velora/shared-types";
import {
  PAYMENT_METHODS,
  formatCurrencyAmount,
  formatShortDate,
  getPaymentMethodLabel,
  getRecurringSourceLabel,
} from "@velora/shared-utils";
import { router } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ScreenHeader } from "@/components/ScreenHeader";
import { veloraApiClient } from "@/lib/api";
import { useAuth } from "@/lib/auth";

const PAGE_SIZE = 15;

export default function TransactionsScreen() {
  const { user } = useAuth();
  const fallbackCurrency = user?.preferences.preferredCurrency ?? "INR";

  const [typeFilter, setTypeFilter] = useState<"" | TransactionType>("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<"" | PaymentMethod>("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: ({ signal }) => veloraApiClient.listCategories(undefined, signal),
  });
  const balanceQuery = useQuery({
    queryKey: ["balance-summary"],
    queryFn: ({ signal }) => veloraApiClient.getBalanceSummary(signal),
  });

  const visibleCategories = useMemo(() => {
    const all = categoriesQuery.data ?? [];
    return typeFilter ? all.filter((item) => item.type === typeFilter) : all;
  }, [categoriesQuery.data, typeFilter]);

  const appliedFrom = /^\d{4}-\d{2}-\d{2}$/.test(fromDate.trim()) ? fromDate.trim() : undefined;
  const appliedTo = /^\d{4}-\d{2}-\d{2}$/.test(toDate.trim()) ? toDate.trim() : undefined;

  const queryParams = useMemo(
    () => ({
      type: typeFilter || undefined,
      categoryId: categoryFilter || undefined,
      paymentMethod: paymentMethodFilter || undefined,
      fromDate: appliedFrom,
      toDate: appliedTo,
      size: PAGE_SIZE,
      sortBy: "transactionDate" as const,
      sortDir: "desc" as const,
    }),
    [typeFilter, categoryFilter, paymentMethodFilter, appliedFrom, appliedTo]
  );

  const transactionsQuery = useInfiniteQuery({
    queryKey: ["transactions", "mobile-list", queryParams],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      veloraApiClient.listTransactions({ ...queryParams, page: pageParam }, signal),
    getNextPageParam: (lastPage) => (lastPage.hasNext ? lastPage.page + 1 : undefined),
  });

  const items = useMemo(
    () => transactionsQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [transactionsQuery.data]
  );

  const totalElements = transactionsQuery.data?.pages[0]?.totalElements ?? 0;
  const currency = balanceQuery.data?.preferredCurrency ?? fallbackCurrency;
  const hasFilters = Boolean(
    typeFilter || categoryFilter || paymentMethodFilter || fromDate.trim() || toDate.trim()
  );

  const clearFilters = () => {
    setTypeFilter("");
    setCategoryFilter("");
    setPaymentMethodFilter("");
    setFromDate("");
    setToDate("");
  };

  return (
    <SafeAreaView className="flex-1 bg-velora-canvas dark:bg-velora-dk-canvas">
      <ScrollView
        contentContainerClassName="px-5 py-4 gap-5"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <ScreenHeader
          title="Transactions"
          rightLabel="+ Add"
          onRightPress={() => router.push("/transactions/new")}
        />

        <View className="flex-row items-center justify-between">
          <Text
            style={{ fontVariant: ["tabular-nums"] }}
            className="text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted"
          >
            {totalElements} {totalElements === 1 ? "entry" : "entries"}
            {balanceQuery.data?.configured
              ? ` · ${formatCurrencyAmount(balanceQuery.data.trackedBalance, currency)}`
              : ""}
          </Text>
          <Pressable onPress={() => setShowFilters((prev) => !prev)}>
            <Text className="text-xs font-medium text-velora-sage dark:text-velora-dk-sage">
              {showFilters ? "Hide filters" : hasFilters ? "Filters (active)" : "Filters"}
            </Text>
          </Pressable>
        </View>

        <View className="flex-row rounded-lg bg-velora-subtle p-1 dark:bg-velora-dk-subtle">
          {(
            [
              { value: "", label: "All" },
              { value: "EXPENSE", label: "Expense" },
              { value: "INCOME", label: "Income" },
            ] as const
          ).map((tab) => {
            const active = typeFilter === tab.value;
            return (
              <Pressable
                key={tab.label}
                onPress={() => {
                  setTypeFilter(tab.value);
                  setCategoryFilter("");
                }}
                className={`flex-1 items-center rounded-md py-2 ${
                  active ? "bg-velora-surface dark:bg-velora-dk-surface" : ""
                }`}
              >
                <Text
                  className={`text-xs font-medium ${
                    active
                      ? "text-velora-ink dark:text-velora-dk-ink"
                      : "text-velora-ink-muted dark:text-velora-dk-ink-muted"
                  }`}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {showFilters && (
          <View className="gap-3.5 rounded-xl border border-velora-border bg-velora-surface p-4 dark:border-velora-dk-border dark:bg-velora-dk-surface">
            <View className="gap-1.5">
              <Text className="text-[11px] font-medium text-velora-ink-muted dark:text-velora-dk-ink-muted">
                Payment method
              </Text>
              <View className="flex-row flex-wrap gap-1.5">
                <Pressable
                  onPress={() => setPaymentMethodFilter("")}
                  className={`rounded-md border px-2.5 py-1.5 ${
                    !paymentMethodFilter
                      ? "border-velora-sage bg-velora-sage-soft dark:border-velora-dk-sage dark:bg-velora-dk-sage-soft"
                      : "border-velora-border dark:border-velora-dk-border"
                  }`}
                >
                  <Text className="text-[11px] text-velora-ink dark:text-velora-dk-ink">All</Text>
                </Pressable>
                {PAYMENT_METHODS.map((method) => (
                  <Pressable
                    key={method.value}
                    onPress={() => setPaymentMethodFilter(method.value)}
                    className={`rounded-md border px-2.5 py-1.5 ${
                      paymentMethodFilter === method.value
                        ? "border-velora-sage bg-velora-sage-soft dark:border-velora-dk-sage dark:bg-velora-dk-sage-soft"
                        : "border-velora-border dark:border-velora-dk-border"
                    }`}
                  >
                    <Text className="text-[11px] text-velora-ink dark:text-velora-dk-ink">
                      {method.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View className="gap-1.5">
              <Text className="text-[11px] font-medium text-velora-ink-muted dark:text-velora-dk-ink-muted">
                Category
              </Text>
              <View className="flex-row flex-wrap gap-1.5">
                <Pressable
                  onPress={() => setCategoryFilter("")}
                  className={`rounded-md border px-2.5 py-1.5 ${
                    !categoryFilter
                      ? "border-velora-sage bg-velora-sage-soft dark:border-velora-dk-sage dark:bg-velora-dk-sage-soft"
                      : "border-velora-border dark:border-velora-dk-border"
                  }`}
                >
                  <Text className="text-[11px] text-velora-ink dark:text-velora-dk-ink">All</Text>
                </Pressable>
                {visibleCategories.map((cat) => (
                  <Pressable
                    key={cat.id}
                    onPress={() => setCategoryFilter(cat.id)}
                    className={`rounded-md border px-2.5 py-1.5 ${
                      categoryFilter === cat.id
                        ? "border-velora-sage bg-velora-sage-soft dark:border-velora-dk-sage dark:bg-velora-dk-sage-soft"
                        : "border-velora-border dark:border-velora-dk-border"
                    }`}
                  >
                    <Text className="text-[11px] text-velora-ink dark:text-velora-dk-ink">
                      {cat.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View className="flex-row gap-2.5">
              <View className="flex-1 gap-1">
                <Text className="text-[11px] font-medium text-velora-ink-muted dark:text-velora-dk-ink-muted">
                  From (YYYY-MM-DD)
                </Text>
                <TextInput
                  value={fromDate}
                  onChangeText={setFromDate}
                  placeholder="2026-01-01"
                  placeholderTextColor="#8C8D83"
                  className="min-h-[40px] rounded-lg border border-velora-border-strong bg-velora-canvas px-3 py-2 text-xs text-velora-ink dark:border-velora-dk-border-strong dark:bg-velora-dk-canvas dark:text-velora-dk-ink"
                />
              </View>
              <View className="flex-1 gap-1">
                <Text className="text-[11px] font-medium text-velora-ink-muted dark:text-velora-dk-ink-muted">
                  To (YYYY-MM-DD)
                </Text>
                <TextInput
                  value={toDate}
                  onChangeText={setToDate}
                  placeholder="2026-12-31"
                  placeholderTextColor="#8C8D83"
                  className="min-h-[40px] rounded-lg border border-velora-border-strong bg-velora-canvas px-3 py-2 text-xs text-velora-ink dark:border-velora-dk-border-strong dark:bg-velora-dk-canvas dark:text-velora-dk-ink"
                />
              </View>
            </View>

            {hasFilters && (
              <Pressable onPress={clearFilters} className="self-end">
                <Text className="text-xs font-medium text-velora-sage dark:text-velora-dk-sage">
                  Clear filters
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {transactionsQuery.isPending ? (
          <View className="items-center py-12">
            <ActivityIndicator size="small" color="#5E7161" />
          </View>
        ) : transactionsQuery.isError ? (
          <View className="gap-3 rounded-xl border border-velora-danger/30 bg-velora-danger-soft p-4 dark:bg-velora-dk-danger-soft">
            <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">
              {transactionsQuery.error instanceof VeloraApiError
                ? transactionsQuery.error.message
                : "Unable to load transactions."}
            </Text>
            <PrimaryButton
              label="Retry"
              variant="secondary"
              onPress={() => void transactionsQuery.refetch()}
            />
          </View>
        ) : items.length === 0 ? (
          <View className="items-center gap-2 border-y border-dashed border-velora-border py-12 dark:border-velora-dk-border">
            <Text className="text-sm font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
              {hasFilters ? "No matching transactions" : "No transactions yet"}
            </Text>
            <Text className="text-center text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted">
              {hasFilters ? "Adjust your filters to see more." : "Tap + Add above to record one."}
            </Text>
          </View>
        ) : (
          <View className="divide-y divide-velora-border border-y border-velora-border dark:divide-velora-dk-border dark:border-velora-dk-border">
            {items.map((tx) => {
              const isIncome = tx.type === "INCOME";
              return (
                <Pressable
                  key={tx.id}
                  onPress={() =>
                    router.push({ pathname: "/transactions/[id]", params: { id: tx.id } })
                  }
                  className="flex-row items-center justify-between py-3.5 active:opacity-65"
                >
                  <View className="mr-3 flex-1">
                    <Text
                      className="text-sm font-medium text-velora-ink dark:text-velora-dk-ink"
                      numberOfLines={1}
                    >
                      {tx.description}
                    </Text>
                    <Text className="mt-0.5 text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted">
                      {tx.categoryName} · {getPaymentMethodLabel(tx.paymentMethod)} ·{" "}
                      {formatShortDate(tx.transactionDate)}
                    </Text>
                    {tx.isRecurring && tx.recurringSourceType && (
                      <Text className="mt-0.5 text-[10px] font-medium text-velora-sage dark:text-velora-dk-sage">
                        {getRecurringSourceLabel(tx.recurringSourceType)}
                      </Text>
                    )}
                    {!tx.includedInBalance && (
                      <Text className="mt-0.5 text-[10px] font-medium text-velora-terracotta dark:text-velora-dk-terracotta">
                        Pre-opening (excluded)
                      </Text>
                    )}
                  </View>
                  <Text
                    style={{ fontVariant: ["tabular-nums"] }}
                    className={`text-sm font-medium ${
                      isIncome
                        ? "text-velora-positive dark:text-velora-dk-positive"
                        : "text-velora-ink dark:text-velora-dk-ink"
                    }`}
                  >
                    {isIncome ? "+" : "−"}
                    {formatCurrencyAmount(tx.amount, currency)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {transactionsQuery.hasNextPage && (
          <PrimaryButton
            label={transactionsQuery.isFetchingNextPage ? "Loading..." : "Load more"}
            variant="secondary"
            loading={transactionsQuery.isFetchingNextPage}
            onPress={() => void transactionsQuery.fetchNextPage()}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
