import { useEffect, useRef, useState, type ComponentRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { VeloraApiError } from "@velora/api-client";
import type { AffordabilityResult, AiMessage } from "@velora/shared-types";
import {
  formatCurrencyAmount,
  getCurrentYearMonth,
  shiftYearMonth,
} from "@velora/shared-utils";
import { affordabilityCheckSchema, extractFieldErrors, sendAiMessageSchema } from "@velora/validation";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FormInput } from "@/components/FormInput";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ScreenHeader } from "@/components/ScreenHeader";
import { veloraApiClient } from "@/lib/api";
import { useAuth } from "@/lib/auth";

type AiTab = "CHAT" | "AFFORDABILITY" | "REVIEW";

function affordabilityBadge(status: AffordabilityResult["status"]): { label: string; tone: string } {
  switch (status) {
    case "COMFORTABLE":
      return {
        label: "Comfortable",
        tone: "text-velora-positive dark:text-velora-dk-positive",
      };
    case "CAUTION":
      return {
        label: "Caution",
        tone: "text-velora-terracotta dark:text-velora-dk-terracotta",
      };
    case "NOT_RECOMMENDED":
      return {
        label: "Not recommended",
        tone: "text-velora-danger dark:text-velora-dk-danger",
      };
    default:
      return {
        label: "Insufficient data",
        tone: "text-velora-ink-muted dark:text-velora-dk-ink-muted",
      };
  }
}

function parseAffordabilityMeta(message: AiMessage): AffordabilityResult | null {
  if (!message.metadataJson) return null;
  try {
    const parsed = JSON.parse(message.metadataJson) as { affordability?: AffordabilityResult };
    return parsed?.affordability ?? null;
  } catch {
    return null;
  }
}

function MobileAffordabilityCard({ result }: { result: AffordabilityResult }) {
  const badge = affordabilityBadge(result.status);
  const currency = result.preferredCurrency;
  return (
    <View className="gap-2.5 rounded-xl border border-velora-border bg-velora-surface p-4 dark:border-velora-dk-border dark:bg-velora-dk-surface">
      <View className="flex-row items-center justify-between gap-2">
        <Text
          style={{ fontVariant: ["tabular-nums"] }}
          className="text-xs font-semibold text-velora-ink dark:text-velora-dk-ink"
        >
          {formatCurrencyAmount(result.purchaseAmount, currency)}
          {result.description ? ` · ${result.description}` : ""}
        </Text>
        <Text className={`text-[11px] font-semibold ${badge.tone}`}>{badge.label}</Text>
      </View>

      <View className="gap-1.5 border-t border-velora-border pt-2.5 dark:border-velora-dk-border">
        <View className="flex-row justify-between">
          <Text className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
            Balance after
          </Text>
          <Text
            style={{ fontVariant: ["tabular-nums"] }}
            className="text-[11px] font-medium text-velora-ink dark:text-velora-dk-ink"
          >
            {formatCurrencyAmount(result.balanceAfterPurchase, currency)}
          </Text>
        </View>
        <View className="flex-row justify-between">
          <Text className="text-[11px] text-velora-ink-muted dark:text-velora-dk-ink-muted">
            Est. month-end after
          </Text>
          <Text
            style={{ fontVariant: ["tabular-nums"] }}
            className="text-[11px] font-medium text-velora-ink dark:text-velora-dk-ink"
          >
            {result.projectedMonthEndBalanceAfter !== null
              ? formatCurrencyAmount(result.projectedMonthEndBalanceAfter, currency)
              : "Insufficient data"}
          </Text>
        </View>
      </View>

      {result.reasons.map((reason, idx) => (
        <Text
          key={idx}
          className="text-[11px] leading-4 text-velora-ink-secondary dark:text-velora-dk-ink-secondary"
        >
          — {reason}
        </Text>
      ))}
      {result.aiExplanation && (
        <Text className="border-t border-velora-border pt-2 text-xs leading-4 text-velora-ink dark:border-velora-dk-border dark:text-velora-dk-ink">
          {result.aiExplanation}
        </Text>
      )}
      <Text className="text-[10px] leading-4 text-velora-ink-muted dark:text-velora-dk-ink-muted">
        {result.disclaimer}
      </Text>
    </View>
  );
}

export default function VeloraAiScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fallbackCurrency = user?.preferences.preferredCurrency ?? "INR";

  const [tab, setTab] = useState<AiTab>("CHAT");
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [chatError, setChatError] = useState<string | null>(null);

  const [purchaseAmount, setPurchaseAmount] = useState("");
  const [purchaseDescription, setPurchaseDescription] = useState("");
  const [affErrors, setAffErrors] = useState<Record<string, string>>({});
  const [affResult, setAffResult] = useState<AffordabilityResult | null>(null);

  const [reviewMonth, setReviewMonth] = useState(shiftYearMonth(getCurrentYearMonth(), -1));

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const statusQuery = useQuery({
    queryKey: ["ai", "status"],
    queryFn: ({ signal }) => veloraApiClient.getAiStatus(signal),
  });

  const conversationsQuery = useQuery({
    queryKey: ["ai", "conversations"],
    queryFn: ({ signal }) => veloraApiClient.listAiConversations(0, 20, signal),
  });

  const detailQuery = useQuery({
    queryKey: ["ai", "conversation", activeConversationId],
    queryFn: ({ signal }) => veloraApiClient.getAiConversation(activeConversationId!, signal),
    enabled: Boolean(activeConversationId),
  });

  const cachedReviewQuery = useQuery({
    queryKey: ["ai", "monthly-review", reviewMonth],
    queryFn: ({ signal }) => veloraApiClient.getCachedMonthlyReview(reviewMonth, signal),
    enabled: tab === "REVIEW",
  });

  const status = statusQuery.data;
  const aiAvailable = Boolean(status?.available);
  const conversations = conversationsQuery.data?.items ?? [];
  const messages = detailQuery.data?.messages ?? [];

  useEffect(() => {
    if (tab === "CHAT" && messages.length > 0) {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [tab, messages.length]);

  const sendMutation = useMutation({
    mutationFn: async (text: string) => {
      let targetId = activeConversationId;
      if (!targetId) {
        const created = await veloraApiClient.createAiConversation();
        targetId = created.id;
        setActiveConversationId(targetId);
      }
      return veloraApiClient.sendAiMessage(targetId, text);
    },
    onSuccess: async (res) => {
      setDraft("");
      setChatError(null);
      setActiveConversationId(res.conversationId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["ai", "conversations"] }),
        queryClient.invalidateQueries({ queryKey: ["ai", "conversation", res.conversationId] }),
      ]);
    },
    onError: (err) => {
      setChatError(
        err instanceof VeloraApiError ? err.message : "Unable to reach Velora AI right now."
      );
    },
  });

  const deleteConvMutation = useMutation({
    mutationFn: (id: string) => veloraApiClient.deleteAiConversation(id),
    onSuccess: async (_res, id) => {
      if (activeConversationId === id) {
        setActiveConversationId(null);
      }
      await queryClient.invalidateQueries({ queryKey: ["ai", "conversations"] });
    },
  });

  const affordabilityMutation = useMutation({
    mutationFn: (payload: { amount: string; description?: string }) =>
      veloraApiClient.checkAffordability(payload),
    onSuccess: (res) => setAffResult(res),
  });

  const reviewMutation = useMutation({
    mutationFn: (forceRefresh: boolean) =>
      veloraApiClient.generateMonthlyReview({ yearMonth: reviewMonth, forceRefresh }),
    onSuccess: (res) => {
      queryClient.setQueryData(["ai", "monthly-review", reviewMonth], res);
    },
  });

  const handleSend = (overrideText?: string) => {
    setChatError(null);
    const parsed = sendAiMessageSchema.safeParse({ content: overrideText ?? draft });
    if (!parsed.success) {
      setChatError(parsed.error.issues[0]?.message ?? "Enter a valid question.");
      return;
    }
    sendMutation.mutate(parsed.data.content);
  };

  const handleAffordability = () => {
    const parsed = affordabilityCheckSchema.safeParse({
      amount: purchaseAmount,
      description: purchaseDescription.trim() || undefined,
    });
    if (!parsed.success) {
      setAffErrors(extractFieldErrors(parsed.error));
      return;
    }
    setAffErrors({});
    affordabilityMutation.mutate(parsed.data);
  };

  const activeReview = reviewMutation.data ?? cachedReviewQuery.data ?? null;

  return (
    <SafeAreaView className="flex-1 bg-velora-canvas dark:bg-velora-dk-canvas">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <View className="px-5 pt-4 gap-3">
          <ScreenHeader
            title="Velora AI"
            subtitle="Budgeting assistant & affordability"
          />

          {status && !status.available && status.unavailableReason && (
            <View className="rounded-lg border border-velora-border bg-velora-subtle px-3.5 py-2.5 dark:border-velora-dk-border dark:bg-velora-dk-subtle">
              <Text className="text-[11px] leading-4 text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                {status.unavailableReason}
              </Text>
            </View>
          )}

          {/* Tabs */}
          <View className="flex-row gap-5 border-b border-velora-border dark:border-velora-dk-border">
            {(
              [
                { id: "CHAT", label: "Chat" },
                { id: "AFFORDABILITY", label: "Affordability" },
                { id: "REVIEW", label: "Review" },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setTab(item.id)}
                  className={`pb-2.5 ${active ? "border-b-2 border-velora-sage dark:border-velora-dk-sage" : ""}`}
                >
                  <Text
                    className={`text-xs ${
                      active
                        ? "font-semibold text-velora-ink dark:text-velora-dk-ink"
                        : "text-velora-ink-muted dark:text-velora-dk-ink-muted"
                    }`}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {tab === "CHAT" && (
          <View className="flex-1">
            {/* Conversation Switcher Strip */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="px-5 py-2.5 gap-2"
              className="max-h-[52px]"
            >
              <Pressable
                onPress={() => {
                  setActiveConversationId(null);
                  setChatError(null);
                }}
                className="justify-center rounded-lg border border-velora-border-strong bg-velora-surface px-3 py-1.5 dark:border-velora-dk-border-strong dark:bg-velora-dk-surface"
              >
                <Text className="text-[11px] font-medium text-velora-sage dark:text-velora-dk-sage">
                  + New
                </Text>
              </Pressable>
              {conversations.map((conv) => (
                <Pressable
                  key={conv.id}
                  onPress={() => {
                    setActiveConversationId(conv.id);
                    setChatError(null);
                  }}
                  onLongPress={() => deleteConvMutation.mutate(conv.id)}
                  className={`justify-center rounded-lg border px-3 py-1.5 ${
                    conv.id === activeConversationId
                      ? "border-velora-sage bg-velora-sage-soft dark:border-velora-dk-sage dark:bg-velora-dk-sage-soft"
                      : "border-velora-border bg-velora-surface dark:border-velora-dk-border dark:bg-velora-dk-surface"
                  }`}
                >
                  <Text
                    numberOfLines={1}
                    className="max-w-[140px] text-[11px] text-velora-ink dark:text-velora-dk-ink"
                  >
                    {conv.title}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <ScrollView
              ref={scrollRef}
              className="flex-1 px-5"
              contentContainerClassName="gap-3 py-3"
              keyboardShouldPersistTaps="handled"
            >
              {status && (
                <Text className="text-[10px] leading-4 text-velora-ink-muted dark:text-velora-dk-ink-muted">
                  {status.privacyDisclosure} {status.adviceDisclaimer}
                </Text>
              )}

              {messages.length === 0 && !sendMutation.isPending ? (
                <View className="gap-2.5 pt-2">
                  <Text className="text-xs font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                    Suggested questions
                  </Text>
                  <View className="flex-row flex-wrap gap-2">
                    {(status?.suggestedQuestions ?? []).map((q) => (
                      <Pressable
                        key={q}
                        disabled={!aiAvailable}
                        onPress={() => handleSend(q)}
                        className="rounded-lg border border-velora-border bg-velora-surface px-3 py-2 dark:border-velora-dk-border dark:bg-velora-dk-surface"
                      >
                        <Text className="text-xs text-velora-ink dark:text-velora-dk-ink">{q}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === "USER";
                  const aff = !isUser ? parseAffordabilityMeta(msg) : null;
                  return (
                    <View
                      key={msg.id}
                      className={`gap-2 ${isUser ? "items-end" : "items-start"}`}
                    >
                      <View
                        className={`max-w-[88%] rounded-xl px-3.5 py-2.5 ${
                          isUser
                            ? "bg-velora-sage dark:bg-velora-dk-sage"
                            : "border border-velora-border bg-velora-surface dark:border-velora-dk-border dark:bg-velora-dk-surface"
                        }`}
                      >
                        <Text
                          className={`text-xs leading-5 ${
                            isUser
                              ? "text-white dark:text-velora-dk-canvas"
                              : "text-velora-ink dark:text-velora-dk-ink"
                          }`}
                        >
                          {msg.content}
                        </Text>
                      </View>
                      {aff && (
                        <View className="w-full">
                          <MobileAffordabilityCard result={aff} />
                        </View>
                      )}
                    </View>
                  );
                })
              )}

              {sendMutation.isPending && (
                <View className="flex-row items-center gap-2 py-2">
                  <ActivityIndicator size="small" color="#5E7161" />
                  <Text className="text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted">
                    Thinking...
                  </Text>
                </View>
              )}

              {chatError && (
                <View className="rounded-lg border border-velora-danger/30 bg-velora-danger-soft px-3.5 py-2.5 dark:bg-velora-dk-danger-soft">
                  <Text className="text-xs text-velora-danger dark:text-velora-dk-danger">
                    {chatError}
                  </Text>
                </View>
              )}
            </ScrollView>

            {/* Input Bar */}
            <View className="flex-row items-center gap-2 border-t border-velora-border px-4 py-3 dark:border-velora-dk-border">
              <TextInput
                value={draft}
                onChangeText={setDraft}
                editable={aiAvailable && !sendMutation.isPending}
                placeholder={aiAvailable ? "Ask about your finances..." : "Set VELORA_AI_API_KEY"}
                placeholderTextColor="#7A7E75"
                className="min-h-[42px] flex-1 rounded-lg border border-velora-border-strong bg-velora-surface px-3 text-xs text-velora-ink dark:border-velora-dk-border-strong dark:bg-velora-dk-surface dark:text-velora-dk-ink"
              />
              <Pressable
                disabled={!aiAvailable || !draft.trim() || sendMutation.isPending}
                onPress={() => handleSend()}
                className="min-h-[42px] justify-center rounded-lg bg-velora-sage px-4 disabled:opacity-50 dark:bg-velora-dk-sage"
              >
                <Text className="text-xs font-semibold text-white dark:text-velora-dk-canvas">
                  Send
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        {tab === "AFFORDABILITY" && (
          <ScrollView
            contentContainerClassName="px-5 py-4 gap-5"
            keyboardShouldPersistTaps="handled"
          >
            <View className="gap-4 rounded-xl border border-velora-border bg-velora-surface p-5 dark:border-velora-dk-border dark:bg-velora-dk-surface">
              <FormInput
                label={`Purchase amount (${fallbackCurrency})`}
                keyboardType="decimal-pad"
                placeholder="60000.00"
                value={purchaseAmount}
                onChangeText={setPurchaseAmount}
                error={affErrors.amount}
              />
              <FormInput
                label="What is it? (optional)"
                placeholder="Laptop"
                value={purchaseDescription}
                onChangeText={setPurchaseDescription}
                error={affErrors.description}
              />
              <PrimaryButton
                label={affordabilityMutation.isPending ? "Analyzing..." : "Analyze purchase"}
                loading={affordabilityMutation.isPending}
                onPress={handleAffordability}
              />
            </View>
            {affResult && <MobileAffordabilityCard result={affResult} />}
          </ScrollView>
        )}

        {tab === "REVIEW" && (
          <ScrollView contentContainerClassName="px-5 py-4 gap-5">
            <View className="flex-row items-center justify-between rounded-xl border border-velora-border bg-velora-surface px-3 py-2 dark:border-velora-dk-border dark:bg-velora-dk-surface">
              <Pressable
                onPress={() => setReviewMonth((m) => shiftYearMonth(m, -1))}
                className="min-h-[36px] justify-center px-3"
              >
                <Text className="text-sm font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                  ‹ Prev
                </Text>
              </Pressable>
              <Text className="text-sm font-semibold text-velora-ink dark:text-velora-dk-ink">
                {reviewMonth}
              </Text>
              <Pressable
                onPress={() => setReviewMonth((m) => shiftYearMonth(m, 1))}
                className="min-h-[36px] justify-center px-3"
              >
                <Text className="text-sm font-medium text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                  Next ›
                </Text>
              </Pressable>
            </View>

            <PrimaryButton
              label={
                reviewMutation.isPending
                  ? "Generating..."
                  : activeReview
                    ? "Regenerate review"
                    : "Generate review"
              }
              loading={reviewMutation.isPending}
              onPress={() => reviewMutation.mutate(Boolean(activeReview))}
            />

            {activeReview ? (
              <View className="gap-3 rounded-xl border border-velora-border bg-velora-surface p-5 dark:border-velora-dk-border dark:bg-velora-dk-surface">
                <Text className="text-xs font-semibold text-velora-ink dark:text-velora-dk-ink">
                  {activeReview.yearMonth} ·{" "}
                  {activeReview.aiNarrativeAvailable
                    ? activeReview.providerUsed
                    : "Deterministic summary"}
                </Text>
                <Text className="text-xs leading-5 text-velora-ink-secondary dark:text-velora-dk-ink-secondary">
                  {activeReview.narrative}
                </Text>
                <Text className="text-[10px] leading-4 text-velora-ink-muted dark:text-velora-dk-ink-muted">
                  {activeReview.disclaimer}
                </Text>
              </View>
            ) : (
              <Text className="py-8 text-center text-xs text-velora-ink-muted dark:text-velora-dk-ink-muted">
                No cached review for {reviewMonth} yet.
              </Text>
            )}
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
