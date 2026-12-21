import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { VeloraApiError } from "@velora/api-client";
import type { Category, TransactionType } from "@velora/shared-types";
import { createCategorySchema, extractFieldErrors, updateCategorySchema } from "@velora/validation";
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

export default function CategoriesScreen() {
  const queryClient = useQueryClient();
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<TransactionType>("EXPENSE");
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [apiError, setApiError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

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
      setFeedback("Custom category added.");
      await queryClient.invalidateQueries({ queryKey: ["categories"] });
    },
    onError: (error) => {
      setApiError(error instanceof VeloraApiError ? error.message : "Unable to add category.");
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
      setApiError(null);
      setFeedback("Custom category deleted.");
      await queryClient.invalidateQueries({ queryKey: ["categories"] });
    },
    onError: (error) => {
      setApiError(error instanceof VeloraApiError ? error.message : "Unable to delete category.");
    },
  });

  const handleCreate = () => {
    setApiError(null);
    setFeedback(null);
    const parsed = createCategorySchema.safeParse({ name: newName, type: newType });
    if (!parsed.success) {
      setCreateErrors(extractFieldErrors(parsed.error));
      return;
    }
    setCreateErrors({});
    createMutation.mutate(parsed.data);
  };

  const handleRename = (id: string) => {
    setApiError(null);
    setFeedback(null);
    const parsed = updateCategorySchema.safeParse({ name: editingName });
    if (!parsed.success) {
      setApiError(parsed.error.issues[0]?.message ?? "Invalid category name.");
      return;
    }
    updateMutation.mutate({ id, name: parsed.data.name });
  };

  const confirmDelete = (category: Category) => {
    Alert.alert(
      "Delete category?",
      `Delete "${category.name}"? Categories used by transactions cannot be deleted.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => deleteMutation.mutate(category.id) },
      ]
    );
  };

  const categories = categoriesQuery.data ?? [];
  const renderGroup = (title: string, items: Category[]) => (
    <View className="gap-2">
      <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
        {title}
      </Text>
      <View className="divide-y divide-velora-border border-y border-velora-border dark:divide-velora-dk-border dark:border-velora-dk-border">
        {items.map((cat) => (
          <View key={cat.id} className="gap-2 py-3">
            {editingId === cat.id ? (
              <View className="gap-2">
                <FormInput label="New name" value={editingName} onChangeText={setEditingName} />
                <View className="flex-row gap-2">
                  <View className="flex-1">
                    <PrimaryButton label="Save" onPress={() => handleRename(cat.id)} />
                  </View>
                  <View className="flex-1">
                    <PrimaryButton
                      label="Cancel"
                      variant="secondary"
                      onPress={() => {
                        setEditingId(null);
                        setEditingName("");
                      }}
                    />
                  </View>
                </View>
              </View>
            ) : (
              <View className="flex-row items-center justify-between">
                <Text className="text-sm text-velora-ink dark:text-velora-dk-ink">{cat.name}</Text>
                {!cat.isSystem ? (
                  <View className="flex-row gap-4">
                    <Pressable
                      onPress={() => {
                        setEditingId(cat.id);
                        setEditingName(cat.name);
                        setApiError(null);
                        setFeedback(null);
                      }}
                    >
                      <Text className="text-xs font-medium text-velora-sage dark:text-velora-dk-sage">
                        Rename
                      </Text>
                    </Pressable>
                    <Pressable onPress={() => confirmDelete(cat)}>
                      <Text className="text-xs font-medium text-velora-danger dark:text-velora-dk-danger">
                        Delete
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <Text className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
                    Default
                  </Text>
                )}
              </View>
            )}
          </View>
        ))}
      </View>
    </View>
  );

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
          <ScreenHeader title="Categories" />

          {apiError && (
            <View className="rounded-lg border border-velora-danger/30 bg-velora-danger-soft px-3.5 py-2.5 dark:bg-velora-dk-danger-soft">
              <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">
                {apiError}
              </Text>
            </View>
          )}
          {feedback && (
            <View className="rounded-lg border border-velora-sage/30 bg-velora-sage-soft px-3.5 py-2.5 dark:bg-velora-dk-sage-soft">
              <Text className="text-xs text-velora-positive dark:text-velora-dk-positive">
                {feedback}
              </Text>
            </View>
          )}

          <View className="gap-3.5 rounded-xl border border-velora-border bg-velora-surface p-5 dark:border-velora-dk-border dark:bg-velora-dk-surface">
            <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
              Add custom category
            </Text>
            <FormInput
              label="Category name"
              placeholder="Pet Care"
              value={newName}
              onChangeText={setNewName}
              error={createErrors.name}
            />
            <View className="flex-row rounded-lg bg-velora-subtle p-1 dark:bg-velora-dk-subtle">
              {(["EXPENSE", "INCOME"] as const).map((option) => (
                <Pressable
                  key={option}
                  onPress={() => setNewType(option)}
                  className={`flex-1 items-center rounded-md py-2 ${
                    newType === option ? "bg-velora-surface dark:bg-velora-dk-surface" : ""
                  }`}
                >
                  <Text className="text-xs font-medium text-velora-ink dark:text-velora-dk-ink">
                    {option === "INCOME" ? "Income" : "Expense"}
                  </Text>
                </Pressable>
              ))}
            </View>
            <PrimaryButton
              label={createMutation.isPending ? "Adding..." : "Add category"}
              loading={createMutation.isPending}
              onPress={handleCreate}
            />
          </View>

          {categoriesQuery.isPending ? (
            <ActivityIndicator size="small" color="#5E7161" />
          ) : (
            <View className="gap-6">
              {renderGroup(
                "Expense categories",
                categories.filter((c) => c.type === "EXPENSE")
              )}
              {renderGroup(
                "Income categories",
                categories.filter((c) => c.type === "INCOME")
              )}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
