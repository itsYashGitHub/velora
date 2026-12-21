import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { VeloraApiError } from "@velora/api-client";
import type { Category, TransactionType } from "@velora/shared-types";
import { createCategorySchema, extractFieldErrors, updateCategorySchema } from "@velora/validation";
import { ConfirmDeleteModal } from "../components/finance/ConfirmDeleteModal";
import { AppShell } from "../components/layout/AppShell";
import { AlertBanner } from "../components/ui/AlertBanner";
import { Button } from "../components/ui/Button";
import { FormField } from "../components/ui/FormField";
import { veloraApiClient } from "../lib/api";

export function CategoriesPage() {
  const queryClient = useQueryClient();

  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<TransactionType>("EXPENSE");
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: ({ signal }) => veloraApiClient.listCategories(undefined, signal),
  });

  const createMutation = useMutation({
    mutationFn: (payload: { name: string; type: TransactionType }) =>
      veloraApiClient.createCategory(payload),
    onSuccess: async () => {
      setNewName("");
      setCreateErrors({});
      setApiError(null);
      setFeedback("Custom category created.");
      await queryClient.invalidateQueries({ queryKey: ["categories"] });
    },
    onError: (error) => {
      setApiError(error instanceof VeloraApiError ? error.message : "Unable to create category.");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      veloraApiClient.updateCategory(id, { name }),
    onSuccess: async () => {
      setEditingId(null);
      setEditingName("");
      setApiError(null);
      setFeedback("Category renamed.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["categories"] }),
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
      ]);
    },
    onError: (error) => {
      setApiError(error instanceof VeloraApiError ? error.message : "Unable to rename category.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => veloraApiClient.deleteCategory(id),
    onSuccess: async () => {
      setDeletingCategory(null);
      setApiError(null);
      setFeedback("Custom category deleted.");
      await queryClient.invalidateQueries({ queryKey: ["categories"] });
    },
    onError: (error) => {
      setDeletingCategory(null);
      setApiError(error instanceof VeloraApiError ? error.message : "Unable to delete category.");
    },
  });

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setApiError(null);
    const parsed = createCategorySchema.safeParse({ name: newName, type: newType });
    if (!parsed.success) {
      setCreateErrors(extractFieldErrors(parsed.error));
      return;
    }
    setCreateErrors({});
    createMutation.mutate(parsed.data);
  };

  const handleSaveRename = (id: string) => {
    setFeedback(null);
    setApiError(null);
    const parsed = updateCategorySchema.safeParse({ name: editingName });
    if (!parsed.success) {
      setApiError(parsed.error.issues[0]?.message ?? "Invalid category name.");
      return;
    }
    updateMutation.mutate({ id, name: parsed.data.name });
  };

  const categories = categoriesQuery.data ?? [];
  const expenseCategories = categories.filter((cat) => cat.type === "EXPENSE");
  const incomeCategories = categories.filter((cat) => cat.type === "INCOME");

  const renderGroup = (title: string, items: Category[]) => (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        <span className="text-xs tabular-nums text-ink-muted">{items.length}</span>
      </div>

      <ul className="divide-y divide-hairline border-y border-hairline">
        {items.map((category) => {
          const isEditing = editingId === category.id;
          return (
            <li key={category.id} className="flex items-center justify-between gap-3 py-3">
              {isEditing ? (
                <div className="flex flex-1 items-center gap-2">
                  <input
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    aria-label="Category name"
                    maxLength={60}
                    className="h-9 w-full rounded-lg border border-sage bg-surface px-3 text-sm text-ink focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveRename(category.id)}
                    aria-label="Save category name"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sage text-sage-contrast"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setEditingName("");
                    }}
                    aria-label="Cancel rename"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-subtle"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="truncate text-sm text-ink">{category.name}</span>
                    {!category.isSystem && (
                      <span className="rounded-[4px] bg-sage-soft px-1.5 py-0.5 text-[10px] font-medium text-sage">
                        Custom
                      </span>
                    )}
                  </div>

                  {!category.isSystem ? (
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(category.id);
                          setEditingName(category.name);
                          setFeedback(null);
                          setApiError(null);
                        }}
                        aria-label={`Rename ${category.name}`}
                        className="rounded-md p-1.5 text-ink-muted hover:bg-subtle hover:text-ink"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFeedback(null);
                          setApiError(null);
                          setDeletingCategory(category);
                        }}
                        aria-label={`Delete ${category.name}`}
                        className="rounded-md p-1.5 text-ink-muted hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] text-ink-muted">Default</span>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );

  return (
    <AppShell>
      <div className="space-y-10">
        <header className="space-y-1">
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-ink">Categories</h1>
          <p className="text-xs text-ink-muted">
            Built-in defaults are shared across devices. Add your own custom categories below.
          </p>
        </header>

        {feedback && <AlertBanner variant="success" message={feedback} />}
        {apiError && <AlertBanner variant="error" message={apiError} />}

        <section className="rounded-xl border border-hairline bg-surface p-6">
          <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">
            Add custom category
          </h2>
          <form
            onSubmit={handleCreate}
            noValidate
            className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <FormField
                label="Category name"
                name="categoryName"
                placeholder="Pet Care, Side Project"
                maxLength={60}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                error={createErrors.name}
              />
            </div>

            <div className="space-y-1.5 sm:w-40">
              <label
                htmlFor="new-category-type"
                className="block text-xs font-medium text-ink-secondary"
              >
                Type
              </label>
              <select
                id="new-category-type"
                value={newType}
                onChange={(e) => setNewType(e.target.value as TransactionType)}
                className="velora-select w-full"
              >
                <option value="EXPENSE">Expense</option>
                <option value="INCOME">Income</option>
              </select>
            </div>

            <Button type="submit" isLoading={createMutation.isPending} className="shrink-0">
              <Plus className="h-3.5 w-3.5" />
              Add
            </Button>
          </form>
        </section>

        {categoriesQuery.isLoading ? (
          <div className="h-44 animate-pulse rounded-xl bg-subtle" />
        ) : (
          <div className="grid gap-10 lg:grid-cols-2">
            {renderGroup("Expense categories", expenseCategories)}
            {renderGroup("Income categories", incomeCategories)}
          </div>
        )}
      </div>

      <ConfirmDeleteModal
        open={Boolean(deletingCategory)}
        title="Delete custom category?"
        description={
          deletingCategory
            ? `Delete "${deletingCategory.name}"? Categories used by existing transactions cannot be removed.`
            : ""
        }
        isDeleting={deleteMutation.isPending}
        onCancel={() => setDeletingCategory(null)}
        onConfirm={() => {
          if (deletingCategory) deleteMutation.mutate(deletingCategory.id);
        }}
      />
    </AppShell>
  );
}
