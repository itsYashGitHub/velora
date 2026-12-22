import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUp, MessageSquarePlus, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { VeloraApiError } from "@velora/api-client";
import type { AffordabilityResult, AiMessage } from "@velora/shared-types";
import {
  formatCurrencyAmount,
  formatDisplayDate,
  getCurrentYearMonth,
  shiftYearMonth,
} from "@velora/shared-utils";
import { affordabilityCheckSchema, extractFieldErrors, sendAiMessageSchema } from "@velora/validation";
import { MonthSelector } from "../components/finance/MonthSelector";
import { AppShell } from "../components/layout/AppShell";
import { AlertBanner } from "../components/ui/AlertBanner";
import { Button } from "../components/ui/Button";
import { FormField } from "../components/ui/FormField";
import { veloraApiClient } from "../lib/api";
import { useAuth } from "../lib/auth";

type AiTab = "CHAT" | "AFFORDABILITY" | "REVIEW";

function affordabilityTone(status: AffordabilityResult["status"]): {
  label: string;
  className: string;
} {
  switch (status) {
    case "COMFORTABLE":
      return { label: "Comfortable", className: "bg-sage-soft text-positive" };
    case "CAUTION":
      return { label: "Proceed with caution", className: "bg-terracotta-soft text-terracotta" };
    case "NOT_RECOMMENDED":
      return { label: "Not recommended", className: "bg-danger-soft text-danger" };
    default:
      return { label: "Insufficient data", className: "bg-subtle text-ink-secondary" };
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

function AffordabilityCard({ result }: { result: AffordabilityResult }) {
  const tone = affordabilityTone(result.status);
  const currency = result.preferredCurrency;
  return (
    <div className="space-y-3 rounded-xl border border-hairline bg-surface p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-ink">
          Affordability check · {formatCurrencyAmount(result.purchaseAmount, currency)}
          {result.description ? ` (${result.description})` : ""}
        </span>
        <span className={`rounded-[4px] px-2 py-0.5 text-[10px] font-medium ${tone.className}`}>
          {tone.label}
        </span>
      </div>

      <dl className="grid gap-x-6 gap-y-2 border-t border-hairline pt-3 sm:grid-cols-2">
        <div className="flex justify-between gap-2">
          <dt className="text-ink-muted">Current balance</dt>
          <dd className="tabular-nums font-medium text-ink">
            {formatCurrencyAmount(result.currentTrackedBalance, currency)}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-ink-muted">Balance after purchase</dt>
          <dd className="tabular-nums font-medium text-ink">
            {formatCurrencyAmount(result.balanceAfterPurchase, currency)}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-ink-muted">Upcoming recurring</dt>
          <dd className="tabular-nums text-ink-secondary">
            {formatCurrencyAmount(result.upcomingRecurringExpenses, currency)}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-ink-muted">Est. month-end after</dt>
          <dd className="tabular-nums font-medium text-ink">
            {result.projectedMonthEndBalanceAfter !== null
              ? formatCurrencyAmount(result.projectedMonthEndBalanceAfter, currency)
              : "Insufficient data"}
          </dd>
        </div>
      </dl>

      {result.reasons.length > 0 && (
        <ul className="space-y-1 border-t border-hairline pt-2.5 text-[11px] leading-relaxed text-ink-secondary">
          {result.reasons.map((reason, idx) => (
            <li key={idx}>— {reason}</li>
          ))}
        </ul>
      )}

      {result.aiExplanation && (
        <p className="whitespace-pre-line border-t border-hairline pt-2.5 text-xs leading-relaxed text-ink">
          {result.aiExplanation}
        </p>
      )}

      <p className="text-[10px] leading-relaxed text-ink-muted">{result.disclaimer}</p>
    </div>
  );
}

export function AiAssistantPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fallbackCurrency = user?.preferences.preferredCurrency ?? "INR";

  const [tab, setTab] = useState<AiTab>("CHAT");
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [chatError, setChatError] = useState<string | null>(null);

  const [purchaseAmount, setPurchaseAmount] = useState("");
  const [purchaseDescription, setPurchaseDescription] = useState("");
  const [affordabilityErrors, setAffordabilityErrors] = useState<Record<string, string>>({});
  const [affordabilityResult, setAffordabilityResult] = useState<AffordabilityResult | null>(null);

  const [reviewMonth, setReviewMonth] = useState(shiftYearMonth(getCurrentYearMonth(), -1));

  const endRef = useRef<HTMLDivElement>(null);

  const statusQuery = useQuery({
    queryKey: ["ai", "status"],
    queryFn: ({ signal }) => veloraApiClient.getAiStatus(signal),
  });

  const conversationsQuery = useQuery({
    queryKey: ["ai", "conversations"],
    queryFn: ({ signal }) => veloraApiClient.listAiConversations(0, 30, signal),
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

  useEffect(() => {
    if (typeof endRef.current?.scrollIntoView === "function") {
      endRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [detailQuery.data?.messages.length]);

  const status = statusQuery.data;
  const aiAvailable = Boolean(status?.available);
  const conversations = conversationsQuery.data?.items ?? [];
  const messages = detailQuery.data?.messages ?? [];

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
    onSuccess: (res) => setAffordabilityResult(res),
  });

  const reviewMutation = useMutation({
    mutationFn: (forceRefresh: boolean) =>
      veloraApiClient.generateMonthlyReview({ yearMonth: reviewMonth, forceRefresh }),
    onSuccess: (res) => {
      queryClient.setQueryData(["ai", "monthly-review", reviewMonth], res);
    },
  });

  const handleSend = (event?: FormEvent, overrideText?: string) => {
    event?.preventDefault();
    setChatError(null);
    const parsed = sendAiMessageSchema.safeParse({ content: overrideText ?? draft });
    if (!parsed.success) {
      setChatError(parsed.error.issues[0]?.message ?? "Enter a valid question.");
      return;
    }
    sendMutation.mutate(parsed.data.content);
  };

  const handleAffordabilitySubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = affordabilityCheckSchema.safeParse({
      amount: purchaseAmount,
      description: purchaseDescription.trim() || undefined,
    });
    if (!parsed.success) {
      setAffordabilityErrors(extractFieldErrors(parsed.error));
      return;
    }
    setAffordabilityErrors({});
    affordabilityMutation.mutate(parsed.data);
  };

  const activeReview = reviewMutation.data ?? cachedReviewQuery.data ?? null;

  return (
    <AppShell>
      <div className="space-y-8">
        <header className="space-y-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-sage" />
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-muted">
              Personal financial assistant
            </p>
          </div>
          <h1 className="text-2xl font-medium tracking-[-0.02em] text-ink">Velora AI</h1>
          {status && (
            <p className="max-w-3xl text-xs leading-relaxed text-ink-muted">
              {status.privacyDisclosure} {status.adviceDisclaimer}
            </p>
          )}
        </header>

        {status && !status.available && status.unavailableReason && (
          <AlertBanner variant="info" message={status.unavailableReason} />
        )}

        {user?.isDemo && (
          <AlertBanner
            variant="info"
            message="Demo preview: sample AI conversations and the monthly review are pre-loaded so you can explore instantly. Live Affordability Check runs deterministically against sample data."
          />
        )}

        {/* Section Tabs */}
        <div className="flex items-center gap-6 border-b border-hairline">
          {(
            [
              { id: "CHAT", label: "Assistant chat" },
              { id: "AFFORDABILITY", label: "Can I afford this?" },
              { id: "REVIEW", label: "Monthly review" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative pb-2.5 text-xs transition-colors ${
                tab === item.id
                  ? "font-medium text-ink after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[1.5px] after:bg-sage"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* CHAT TAB */}
        {tab === "CHAT" && (
          <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
            {/* Conversation Sidebar */}
            <aside className="space-y-3 border-b border-hairline pb-5 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-5">
              <Button
                variant="secondary"
                size="sm"
                className="w-full justify-start"
                onClick={() => {
                  setActiveConversationId(null);
                  setChatError(null);
                }}
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                New conversation
              </Button>

              {conversations.length === 0 ? (
                <p className="text-xs text-ink-muted">No saved conversations yet.</p>
              ) : (
                <ul className="space-y-1">
                  {conversations.map((conv) => {
                    const selected = conv.id === activeConversationId;
                    return (
                      <li
                        key={conv.id}
                        className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                          selected ? "bg-subtle font-medium text-ink" : "text-ink-secondary hover:bg-subtle/60"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveConversationId(conv.id);
                            setChatError(null);
                          }}
                          className="min-w-0 flex-1 truncate text-left"
                        >
                          {conv.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteConvMutation.mutate(conv.id)}
                          aria-label={`Delete conversation ${conv.title}`}
                          className="shrink-0 rounded p-1 text-ink-muted opacity-70 transition-colors hover:bg-surface hover:text-danger hover:opacity-100"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </aside>

            {/* Chat Pane */}
            <section className="flex min-h-[460px] flex-col rounded-xl border border-hairline bg-surface">
              <div className="flex-1 space-y-5 overflow-y-auto p-5">
                {messages.length === 0 && !sendMutation.isPending ? (
                  <div className="space-y-5 py-6">
                    <div className="space-y-1">
                      <h2 className="text-sm font-semibold text-ink">
                        Ask about your spending, budgets, or outlook
                      </h2>
                      <p className="text-xs text-ink-muted">
                        Answers use live aggregated metrics from your Velora account.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(status?.suggestedQuestions ?? []).map((q) => (
                        <button
                          key={q}
                          type="button"
                          disabled={!aiAvailable}
                          onClick={() => handleSend(undefined, q)}
                          className="rounded-lg border border-hairline bg-canvas px-3 py-1.5 text-xs text-ink-secondary transition-colors hover:border-hairline-strong hover:text-ink disabled:opacity-50"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isUser = msg.role === "USER";
                    const affordabilityMeta = !isUser ? parseAffordabilityMeta(msg) : null;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col gap-2 ${isUser ? "items-end" : "items-start"}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-xl px-4 py-3 text-xs leading-relaxed ${
                            isUser
                              ? "bg-sage text-sage-contrast"
                              : "border border-hairline bg-canvas text-ink"
                          }`}
                        >
                          <p className="whitespace-pre-line">{msg.content}</p>
                        </div>
                        {affordabilityMeta && (
                          <div className="w-full max-w-[92%]">
                            <AffordabilityCard result={affordabilityMeta} />
                          </div>
                        )}
                      </div>
                    );
                  })
                )}

                {sendMutation.isPending && (
                  <p className="text-xs text-ink-muted">Thinking with your latest metrics...</p>
                )}
                <div ref={endRef} />
              </div>

              {chatError && (
                <div className="px-5 pb-3">
                  <AlertBanner variant="error" message={chatError} />
                </div>
              )}

              <form
                onSubmit={(e) => handleSend(e)}
                className="flex items-center gap-2 border-t border-hairline p-3"
              >
                <input
                  type="text"
                  aria-label="Message Velora AI"
                  placeholder={
                    aiAvailable
                      ? "Ask e.g. How much did I spend this month?"
                      : "Configure VELORA_AI_API_KEY on the server to chat"
                  }
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  disabled={!aiAvailable || sendMutation.isPending}
                  className="h-10 flex-1 rounded-lg border border-hairline-strong bg-canvas px-3 text-xs text-ink placeholder:text-ink-muted focus:border-sage focus:outline-none disabled:opacity-60"
                />
                <Button
                  type="submit"
                  size="sm"
                  className="h-10 px-3.5"
                  isLoading={sendMutation.isPending}
                  disabled={!aiAvailable || !draft.trim()}
                  aria-label="Send message"
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
              </form>
            </section>
          </div>
        )}

        {/* AFFORDABILITY TAB */}
        {tab === "AFFORDABILITY" && (
          <section className="mx-auto max-w-2xl space-y-6">
            <div className="rounded-xl border border-hairline bg-surface p-6">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-ink">Can I afford this purchase?</h2>
                <p className="text-xs text-ink-muted">
                  Deterministic analysis using your current tracked balance, remaining monthly
                  budget, upcoming recurring commitments, and historical spending pace. Works even
                  when AI chat is offline.
                </p>
              </div>

              <form onSubmit={handleAffordabilitySubmit} noValidate className="mt-5 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    label={`Purchase amount (${fallbackCurrency})`}
                    name="purchaseAmount"
                    inputMode="decimal"
                    placeholder="60000.00"
                    value={purchaseAmount}
                    onChange={(e) => setPurchaseAmount(e.target.value)}
                    error={affordabilityErrors.amount}
                    className="tabular-nums"
                  />
                  <FormField
                    label="What is it? (optional)"
                    name="purchaseDescription"
                    placeholder="e.g. Laptop"
                    value={purchaseDescription}
                    onChange={(e) => setPurchaseDescription(e.target.value)}
                    error={affordabilityErrors.description}
                  />
                </div>
                {affordabilityMutation.isError && (
                  <AlertBanner
                    variant="error"
                    message={
                      affordabilityMutation.error instanceof VeloraApiError
                        ? affordabilityMutation.error.message
                        : "Unable to analyze affordability right now."
                    }
                  />
                )}
                <div className="flex justify-end">
                  <Button type="submit" isLoading={affordabilityMutation.isPending}>
                    Analyze purchase
                  </Button>
                </div>
              </form>
            </div>

            {affordabilityResult && <AffordabilityCard result={affordabilityResult} />}
          </section>
        )}

        {/* MONTHLY REVIEW TAB */}
        {tab === "REVIEW" && (
          <section className="mx-auto max-w-3xl space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <MonthSelector yearMonth={reviewMonth} onChange={setReviewMonth} />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  className="h-9"
                  isLoading={reviewMutation.isPending}
                  onClick={() => reviewMutation.mutate(Boolean(activeReview))}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {activeReview ? "Regenerate review" : "Generate review"}
                </Button>
              </div>
            </div>

            {reviewMutation.isError && (
              <AlertBanner
                variant="error"
                message={
                  reviewMutation.error instanceof VeloraApiError
                    ? reviewMutation.error.message
                    : "Unable to generate monthly review."
                }
              />
            )}

            {!activeReview ? (
              <div className="rounded-xl border border-dashed border-hairline py-12 text-center">
                <p className="text-sm font-medium text-ink-secondary">
                  No cached review for {reviewMonth} yet
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Reviews are generated on demand and cached automatically until that month's data
                  changes.
                </p>
              </div>
            ) : (
              <div className="space-y-6 rounded-xl border border-hairline bg-surface p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline pb-4">
                  <h2 className="text-sm font-semibold text-ink">
                    Monthly review · {activeReview.yearMonth}
                  </h2>
                  <span className="text-[11px] text-ink-muted">
                    {activeReview.cached ? "Cached · " : ""}
                    {activeReview.aiNarrativeAvailable ? activeReview.providerUsed : "Deterministic summary"}
                    {" · "}
                    {formatDisplayDate(activeReview.generatedAt)}
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div>
                    <dt className="text-[11px] text-ink-muted">Income</dt>
                    <dd className="mt-1 text-base font-medium tabular-nums text-positive">
                      {formatCurrencyAmount(
                        activeReview.summary.totalIncome,
                        activeReview.preferredCurrency
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-ink-muted">Expenses</dt>
                    <dd className="mt-1 text-base font-medium tabular-nums text-ink">
                      {formatCurrencyAmount(
                        activeReview.summary.totalExpenses,
                        activeReview.preferredCurrency
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-ink-muted">Net savings</dt>
                    <dd className="mt-1 text-base font-medium tabular-nums text-ink">
                      {formatCurrencyAmount(
                        activeReview.summary.netSavings,
                        activeReview.preferredCurrency
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-ink-muted">Savings rate</dt>
                    <dd className="mt-1 text-base font-medium tabular-nums text-ink">
                      {activeReview.summary.savingsRatePercent !== null
                        ? `${activeReview.summary.savingsRatePercent}%`
                        : "—"}
                    </dd>
                  </div>
                </dl>

                <div className="whitespace-pre-line border-t border-hairline pt-4 text-xs leading-relaxed text-ink-secondary">
                  {activeReview.narrative}
                </div>

                <p className="border-t border-hairline pt-3 text-[10px] text-ink-muted">
                  {activeReview.disclaimer}
                </p>
              </div>
            )}
          </section>
        )}
      </div>
    </AppShell>
  );
}
