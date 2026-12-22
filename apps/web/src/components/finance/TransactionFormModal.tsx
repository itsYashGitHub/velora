import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, X } from "lucide-react";
import { VeloraApiError } from "@velora/api-client";
import type { PaymentMethod, Transaction, TransactionType } from "@velora/shared-types";
import { PAYMENT_METHODS, getTodayIsoDate } from "@velora/shared-utils";
import { createTransactionSchema, extractFieldErrors } from "@velora/validation";
import { veloraApiClient } from "../../lib/api";
import { AlertBanner } from "../ui/AlertBanner";
import { Button } from "../ui/Button";
import { FormField } from "../ui/FormField";

interface TransactionFormModalProps {
  open: boolean;
  preferredCurrency: string;
  transaction?: Transaction | null;
  initialType?: TransactionType;
  onClose: () => void;
  onSaved?: (saved: Transaction) => void;
  onRequestDelete?: (transaction: Transaction) => void;
}

export function TransactionFormModal({
  open,
  preferredCurrency,
  transaction = null,
  initialType = "EXPENSE",
  onClose,
  onSaved,
  onRequestDelete,
}: TransactionFormModalProps) {
  const queryClient = useQueryClient();
  const isEditing = Boolean(transaction);
  const submittingRef = useRef(false);

  const [type, setType] = useState<TransactionType>(transaction?.type ?? initialType);
  const [amount, setAmount] = useState(transaction?.amount ?? "");
  const [description, setDescription] = useState(transaction?.description ?? "");
  const [categoryId, setCategoryId] = useState(transaction?.categoryId ?? "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    transaction?.paymentMethod ?? "UPI"
  );
  const [merchantOrPayee, setMerchantOrPayee] = useState(transaction?.merchantOrPayee ?? "");
  const [transactionDate, setTransactionDate] = useState(
    transaction?.transactionDate ?? getTodayIsoDate()
  );
  const [notes, setNotes] = useState(transaction?.notes ?? "");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: categories = [], isLoading: categoriesLoading } = useQuery({
    queryKey: ["categories"],
    queryFn: ({ signal }) => veloraApiClient.listCategories(undefined, signal),
    enabled: open,
  });

  const filteredCategories = useMemo(
    () => categories.filter((category) => category.type === type),
    [categories, type]
  );

  useEffect(() => {
    if (!open) return;
    setType(transaction?.type ?? initialType);
    setAmount(transaction?.amount ?? "");
    setDescription(transaction?.description ?? "");
    setCategoryId(transaction?.categoryId ?? "");
    setPaymentMethod(transaction?.paymentMethod ?? "UPI");
    setMerchantOrPayee(transaction?.merchantOrPayee ?? "");
    setTransactionDate(transaction?.transactionDate ?? getTodayIsoDate());
    setNotes(transaction?.notes ?? "");
    setFieldErrors({});
    setApiError(null);
    submittingRef.current = false;
  }, [open, transaction, initialType]);

  useEffect(() => {
    if (!open || filteredCategories.length === 0) return;
    if (!filteredCategories.some((item) => item.id === categoryId)) {
      setCategoryId(filteredCategories[0].id);
    }
  }, [open, filteredCategories, categoryId]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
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
      const saved = transaction
        ? await veloraApiClient.updateTransaction(transaction.id, {
            ...parsed.data,
            merchantOrPayee: merchantOrPayee.trim(),
            notes: notes.trim(),
          })
        : await veloraApiClient.createTransaction(parsed.data);

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
        queryClient.invalidateQueries({ queryKey: ["balance-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["analytics"] }),
        queryClient.invalidateQueries({ queryKey: ["budgets"] }),
        queryClient.invalidateQueries({ queryKey: ["insights"] }),
        queryClient.invalidateQueries({ queryKey: ["notifications"] }),
      ]);
      onSaved?.(saved);
      onClose();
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#242722]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transaction-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-hairline bg-surface p-6 shadow-overlay">
        <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
          <div>
            <h2
              id="transaction-modal-title"
              className="text-base font-semibold tracking-[-0.015em] text-ink"
            >
              {isEditing ? "Edit transaction" : "Add transaction"}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              {isEditing
                ? "Changes recalculate your tracked balance automatically."
                : "Record an income or expense entry."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} noValidate className="mt-5 space-y-4">
          {apiError && <AlertBanner variant="error" message={apiError} />}

          <div
            role="group"
            aria-label="Transaction type"
            className="grid grid-cols-2 gap-1 rounded-lg bg-subtle p-1"
          >
            {(["EXPENSE", "INCOME"] as const).map((option) => {
              const active = type === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setType(option)}
                  className={`h-8 rounded-md text-xs font-medium transition-colors ${
                    active
                      ? option === "INCOME"
                        ? "bg-surface text-positive shadow-subtle"
                        : "bg-surface text-terracotta shadow-subtle"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {option === "INCOME" ? "Income" : "Expense"}
                </button>
              );
            })}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label={`Amount (${preferredCurrency})`}
              name="amount"
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              error={fieldErrors.amount}
              className="tabular-nums"
            />
            <FormField
              label="Date"
              name="transactionDate"
              type="date"
              value={transactionDate}
              onChange={(e) => setTransactionDate(e.target.value)}
              error={fieldErrors.transactionDate}
            />
          </div>

          <FormField
            label="Description"
            name="description"
            placeholder={type === "INCOME" ? "Monthly salary" : "Dinner with friends"}
            maxLength={160}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            error={fieldErrors.description}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="tx-category" className="block text-xs font-medium text-ink-secondary">
                Category
              </label>
              <select
                id="tx-category"
                name="categoryId"
                value={categoryId}
                disabled={categoriesLoading || filteredCategories.length === 0}
                onChange={(e) => setCategoryId(e.target.value)}
                className="velora-select w-full"
              >
                {filteredCategories.length === 0 && (
                  <option value="">{categoriesLoading ? "Loading…" : "No categories"}</option>
                )}
                {filteredCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {fieldErrors.categoryId && (
                <p role="alert" className="text-xs text-danger">
                  {fieldErrors.categoryId}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="tx-payment-method"
                className="block text-xs font-medium text-ink-secondary"
              >
                Payment method
              </label>
              <select
                id="tx-payment-method"
                name="paymentMethod"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="velora-select w-full"
              >
                {PAYMENT_METHODS.map((method) => (
                  <option key={method.value} value={method.value}>
                    {method.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {type === "EXPENSE" && paymentMethod === "CREDIT_CARD" && (
            <AlertBanner
              variant="info"
              message="Credit-card purchases reduce your tracked balance immediately. Avoid recording the later card bill payment as another expense."
            />
          )}

          <FormField
            label="Merchant or payee (optional)"
            name="merchantOrPayee"
            placeholder={type === "INCOME" ? "Employer or client" : "Swiggy, Amazon"}
            maxLength={120}
            value={merchantOrPayee}
            onChange={(e) => setMerchantOrPayee(e.target.value)}
            error={fieldErrors.merchantOrPayee}
          />

          <div className="space-y-1.5">
            <label htmlFor="tx-notes" className="block text-xs font-medium text-ink-secondary">
              Notes (optional)
            </label>
            <textarea
              id="tx-notes"
              name="notes"
              rows={2}
              maxLength={500}
              placeholder="Any extra context"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-hairline-strong bg-surface px-3 py-2 text-sm text-ink placeholder-ink-muted transition-colors focus:border-sage focus:outline-none"
            />
            {fieldErrors.notes && (
              <p role="alert" className="text-xs text-danger">
                {fieldErrors.notes}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2.5 border-t border-hairline pt-4">
            <div>
              {transaction && onRequestDelete && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => onRequestDelete(transaction)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-danger transition-colors hover:bg-danger-soft disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
            </div>
            <div className="flex gap-2.5">
              <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button type="submit" isLoading={isSubmitting}>
                {isSubmitting
                  ? "Saving..."
                  : isEditing
                    ? "Save changes"
                    : type === "INCOME"
                      ? "Add income"
                      : "Add expense"}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
