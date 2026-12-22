import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { VeloraApiError } from "@velora/api-client";
import type { PaymentMethod, Transaction, TransactionType } from "@velora/shared-types";
import {
  PAYMENT_METHODS,
  formatCurrencyAmount,
  formatShortDate,
  getPaymentMethodLabel,
  getRecurringSourceLabel,
} from "@velora/shared-utils";
import { ConfirmDeleteModal } from "../components/finance/ConfirmDeleteModal";
import { TransactionFormModal } from "../components/finance/TransactionFormModal";
import { AppShell } from "../components/layout/AppShell";
import { AlertBanner } from "../components/ui/AlertBanner";
import { Button } from "../components/ui/Button";
import { useAuth } from "../lib/auth";
import { veloraApiClient } from "../lib/api";

const PAGE_SIZE = 15;

export function TransactionsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const currency = user?.preferences.preferredCurrency ?? "INR";

  const [typeFilter, setTypeFilter] = useState<"" | TransactionType>("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<"" | PaymentMethod>("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(0);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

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

  const filters = useMemo(
    () => ({
      type: typeFilter || undefined,
      categoryId: categoryFilter || undefined,
      paymentMethod: paymentMethodFilter || undefined,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      page,
      size: PAGE_SIZE,
      sortBy: "transactionDate" as const,
      sortDir: "desc" as const,
    }),
    [typeFilter, categoryFilter, paymentMethodFilter, fromDate, toDate, page]
  );

  const transactionsQuery = useQuery({
    queryKey: ["transactions", "list", filters],
    queryFn: ({ signal }) => veloraApiClient.listTransactions(filters, signal),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => veloraApiClient.deleteTransaction(id),
    onSuccess: async () => {
      setDeletingTx(null);
      setActionError(null);
      setFeedback("Transaction deleted and tracked balance updated.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
        queryClient.invalidateQueries({ queryKey: ["balance-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["analytics"] }),
        queryClient.invalidateQueries({ queryKey: ["budgets"] }),
        queryClient.invalidateQueries({ queryKey: ["insights"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      ]);
    },
    onError: (error) => {
      setDeletingTx(null);
      setActionError(
        error instanceof VeloraApiError
          ? error.message
          : "Unable to delete this transaction right now."
      );
    },
  });

  const hasActiveFilters = Boolean(
    typeFilter || categoryFilter || paymentMethodFilter || fromDate || toDate
  );

  const resetFilters = () => {
    setTypeFilter("");
    setCategoryFilter("");
    setPaymentMethodFilter("");
    setFromDate("");
    setToDate("");
    setPage(0);
  };

  const pageData = transactionsQuery.data;
  const items = pageData?.items ?? [];
  const resolvedCurrency = balanceQuery.data?.preferredCurrency ?? currency;

  return (
    <AppShell>
      <div className="space-y-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl font-medium tracking-[-0.02em] text-ink">Transactions</h1>
            <p className="text-xs text-ink-muted">
              {balanceQuery.data?.configured ? (
                <>
                  Overall tracked balance:{" "}
                  <span className="font-medium tabular-nums text-ink">
                    {formatCurrencyAmount(balanceQuery.data.trackedBalance, resolvedCurrency)}
                  </span>
                </>
              ) : (
                "Complete ledger of income and expense entries."
              )}
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => {
              setEditingTx(null);
              setFeedback(null);
              setActionError(null);
              setIsFormOpen(true);
            }}
            className="h-9 shrink-0 px-3.5"
          >
            <Plus className="h-3.5 w-3.5" />
            Add transaction
          </Button>
        </header>

        {feedback && <AlertBanner variant="success" message={feedback} />}
        {actionError && <AlertBanner variant="error" message={actionError} />}

        {/* Quiet Filter Row */}
        <section className="rounded-xl border border-hairline bg-surface p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1">
              <label htmlFor="filter-type" className="block text-[11px] font-medium text-ink-muted">
                Type
              </label>
              <select
                id="filter-type"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value as "" | TransactionType);
                  setCategoryFilter("");
                  setPage(0);
                }}
                className="velora-select h-9 w-full text-xs"
              >
                <option value="">All types</option>
                <option value="INCOME">Income</option>
                <option value="EXPENSE">Expense</option>
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="filter-category"
                className="block text-[11px] font-medium text-ink-muted"
              >
                Category
              </label>
              <select
                id="filter-category"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(0);
                }}
                className="velora-select h-9 w-full text-xs"
              >
                <option value="">All categories</option>
                {visibleCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="filter-method"
                className="block text-[11px] font-medium text-ink-muted"
              >
                Payment method
              </label>
              <select
                id="filter-method"
                value={paymentMethodFilter}
                onChange={(e) => {
                  setPaymentMethodFilter(e.target.value as "" | PaymentMethod);
                  setPage(0);
                }}
                className="velora-select h-9 w-full text-xs"
              >
                <option value="">All methods</option>
                {PAYMENT_METHODS.map((method) => (
                  <option key={method.value} value={method.value}>
                    {method.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="filter-from" className="block text-[11px] font-medium text-ink-muted">
                From date
              </label>
              <input
                id="filter-from"
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(0);
                }}
                className="velora-select h-9 w-full text-xs"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="filter-to" className="block text-[11px] font-medium text-ink-muted">
                To date
              </label>
              <input
                id="filter-to"
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(0);
                }}
                className="velora-select h-9 w-full text-xs"
              />
            </div>
          </div>

          {hasActiveFilters && (
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-sage hover:underline"
              >
                Clear filters
              </button>
            </div>
          )}
        </section>

        {/* Ledger Rows */}
        <section>
          {transactionsQuery.isLoading ? (
            <div className="space-y-3 border-t border-hairline pt-4">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="h-12 animate-pulse rounded bg-subtle" />
              ))}
            </div>
          ) : transactionsQuery.isError ? (
            <AlertBanner
              variant="error"
              message={
                transactionsQuery.error instanceof VeloraApiError
                  ? transactionsQuery.error.message
                  : "Unable to load transactions."
              }
            />
          ) : items.length === 0 ? (
            <div className="border-y border-dashed border-hairline py-14 text-center">
              <p className="text-sm font-medium text-ink-secondary">
                {hasActiveFilters ? "No transactions match your filters" : "No transactions yet"}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {hasActiveFilters
                  ? "Adjust or clear your filters to view more entries."
                  : "Add your first income or expense to begin your ledger."}
              </p>
              {hasActiveFilters ? (
                <Button variant="secondary" size="sm" onClick={resetFilters} className="mt-4">
                  Reset filters
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingTx(null);
                    setIsFormOpen(true);
                  }}
                  className="mt-4"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add transaction
                </Button>
              )}
            </div>
          ) : (
            <>
              <div className="hidden grid-cols-[110px_1fr_150px_120px_120px_68px] gap-3 border-b border-hairline pb-2.5 text-[11px] font-medium uppercase tracking-[0.05em] text-ink-muted md:grid">
                <span>Date</span>
                <span>Description</span>
                <span>Category</span>
                <span>Method</span>
                <span className="text-right">Amount</span>
                <span />
              </div>

              <ul className="divide-y divide-hairline border-b border-hairline">
                {items.map((tx) => {
                  const isIncome = tx.type === "INCOME";
                  return (
                    <li
                      key={tx.id}
                      className="flex flex-col gap-2 py-3.5 transition-colors hover:bg-subtle/50 md:grid md:grid-cols-[110px_1fr_150px_120px_120px_68px] md:items-center md:gap-3"
                    >
                      <span className="hidden text-xs tabular-nums text-ink-muted md:block">
                        {formatShortDate(tx.transactionDate)}
                      </span>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-medium text-ink">
                            {tx.description}
                          </p>
                          {tx.isRecurring && tx.recurringSourceType && (
                            <span className="rounded-[4px] bg-sage-soft px-1.5 py-0.5 text-[10px] font-medium text-sage">
                              {getRecurringSourceLabel(tx.recurringSourceType)}
                            </span>
                          )}
                          {!tx.includedInBalance && (
                            <span className="rounded-[4px] bg-terracotta-soft px-1.5 py-0.5 text-[10px] font-medium text-terracotta">
                              Pre-opening
                            </span>
                          )}
                        </div>
                        {(tx.merchantOrPayee || tx.notes) && (
                          <p className="mt-0.5 truncate text-xs text-ink-muted">
                            {[tx.merchantOrPayee, tx.notes].filter(Boolean).join(" · ")}
                          </p>
                        )}
                        <p className="mt-0.5 text-xs text-ink-muted md:hidden">
                          {tx.categoryName} · {getPaymentMethodLabel(tx.paymentMethod)} ·{" "}
                          {formatShortDate(tx.transactionDate)}
                        </p>
                      </div>

                      <span className="hidden truncate text-xs text-ink-secondary md:block">
                        {tx.categoryName}
                      </span>

                      <span className="hidden text-xs text-ink-muted md:block">
                        {getPaymentMethodLabel(tx.paymentMethod)}
                      </span>

                      <div className="flex items-center justify-between gap-3 md:col-span-2 md:grid md:grid-cols-[120px_68px] md:items-center md:justify-end">
                        <span
                          className={`text-sm font-medium tabular-nums md:text-right ${
                            isIncome ? "text-positive" : "text-ink"
                          }`}
                        >
                          {isIncome ? "+" : "−"}
                          {formatCurrencyAmount(tx.amount, resolvedCurrency)}
                        </span>

                        <div className="flex items-center justify-end gap-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTx(tx);
                              setFeedback(null);
                              setActionError(null);
                              setIsFormOpen(true);
                            }}
                            aria-label={`Edit ${tx.description}`}
                            className="rounded-md p-1.5 text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFeedback(null);
                              setActionError(null);
                              setDeletingTx(tx);
                            }}
                            aria-label={`Delete ${tx.description}`}
                            className="rounded-md p-1.5 text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {pageData && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 text-xs text-ink-muted">
                  <span className="tabular-nums">
                    Showing {items.length} of {pageData.totalElements}{" "}
                    {pageData.totalElements === 1 ? "entry" : "entries"}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!pageData.hasPrevious}
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Prev
                    </Button>
                    <span className="px-1 tabular-nums text-ink-secondary">
                      {pageData.page + 1} / {Math.max(1, pageData.totalPages)}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!pageData.hasNext}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      <TransactionFormModal
        open={isFormOpen}
        preferredCurrency={resolvedCurrency}
        transaction={editingTx}
        onClose={() => setIsFormOpen(false)}
        onSaved={() =>
          setFeedback(editingTx ? "Transaction updated." : "Transaction added.")
        }
        onRequestDelete={(tx) => {
          setIsFormOpen(false);
          setFeedback(null);
          setActionError(null);
          setDeletingTx(tx);
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(deletingTx)}
        title="Delete transaction?"
        description={
          deletingTx
            ? `Permanently remove "${deletingTx.description}" (${formatCurrencyAmount(deletingTx.amount, resolvedCurrency)}) and recalculate your tracked balance?`
            : ""
        }
        isDeleting={deleteMutation.isPending}
        onCancel={() => setDeletingTx(null)}
        onConfirm={() => {
          if (deletingTx) deleteMutation.mutate(deletingTx.id);
        }}
      />
    </AppShell>
  );
}
