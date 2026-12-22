import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthResponse, UserProfile } from "@velora/shared-types";
import { AppRoutes } from "../App";
import { veloraApiClient } from "../lib/api";
import { AuthProvider, resetAuthBootstrapForTests } from "../lib/auth";
import { ThemeProvider } from "../lib/theme";

const mockUser: UserProfile = {
  id: "11111111-1111-1111-1111-111111111111",
  fullName: "Aarav Sharma",
  email: "aarav@example.com",
  accountStatus: "ACTIVE",
  preferences: { preferredCurrency: "INR", timezone: "Asia/Kolkata" },
  createdAt: "2026-12-18T12:00:00Z",
  updatedAt: "2026-12-18T12:00:00Z",
};

const mockSession: AuthResponse = {
  accessToken: "mock-access-token",
  tokenType: "Bearer",
  expiresIn: 900,
  user: mockUser,
};

async function loginAndOpenAi() {
  const user = userEvent.setup();
  vi.spyOn(veloraApiClient, "login").mockResolvedValue(mockSession);
  vi.spyOn(veloraApiClient, "getHealth").mockResolvedValue({
    service: "velora-backend",
    status: "UP",
    database: { status: "UP", engine: "PostgreSQL 16.16" },
    version: "0.1.0-SNAPSHOT",
    environment: "dev",
    timestamp: "2026-12-21T00:00:00Z",
  });
  vi.spyOn(veloraApiClient, "getBalanceSummary").mockResolvedValue({
    configured: true,
    openingBalance: "20000.00",
    openingBalanceDate: "2026-10-01",
    totalIncome: "50000.00",
    totalExpenses: "10000.00",
    trackedBalance: "60000.00",
    eligibleTransactionCount: 5,
    preferredCurrency: "INR",
    disclaimer: "Estimated balance.",
  });
  vi.spyOn(veloraApiClient, "listTransactions").mockResolvedValue({
    items: [],
    page: 0,
    size: 6,
    totalElements: 0,
    totalPages: 0,
    hasNext: false,
    hasPrevious: false,
  });
  vi.spyOn(veloraApiClient, "getMonthlyAnalyticsSummary").mockResolvedValue({
    yearMonth: "2026-12",
    preferredCurrency: "INR",
    totalIncome: "50000.00",
    totalExpenses: "10000.00",
    netSavings: "40000.00",
    transactionCount: 5,
    budget: {
      id: "b-1",
      yearMonth: "2026-12",
      configured: false,
      enabled: false,
      budgetAmount: "0.00",
      spentAmount: "10000.00",
      remainingAmount: "0.00",
      exceededAmount: "0.00",
      utilizationPercent: "0.00",
      status: "UNCONFIGURED",
      preferredCurrency: "INR",
    },
  });
  vi.spyOn(veloraApiClient, "getCategorySpending").mockResolvedValue({
    yearMonth: "2026-12",
    preferredCurrency: "INR",
    totalExpenses: "0.00",
    categories: [],
  });
  vi.spyOn(veloraApiClient, "getUpcomingRecurring").mockResolvedValue({
    asOfDate: "2026-12-22",
    timezone: "Asia/Kolkata",
    preferredCurrency: "INR",
    upcomingIncome: [],
    upcomingExpenses: [],
    totalUpcomingIncome: "0.00",
    totalUpcomingExpenses: "0.00",
    disclaimer: "Expected entries only.",
  });
  vi.spyOn(veloraApiClient, "getUnreadNotificationCount").mockResolvedValue({ unreadCount: 0 });
  vi.spyOn(veloraApiClient, "listAiConversations").mockResolvedValue({
    items: [],
    page: 0,
    size: 30,
    totalElements: 0,
    totalPages: 0,
    hasNext: false,
    hasPrevious: false,
  });

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider skipBootstrap>
          <MemoryRouter initialEntries={["/login"]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );

  await user.type(screen.getByLabelText(/email address/i), "aarav@example.com");
  await user.type(screen.getByLabelText(/^password$/i), "StrongPass123");
  await user.click(screen.getByRole("button", { name: /^sign in$/i }));
  await screen.findByRole("heading", { name: /welcome back, aarav/i });
  await user.click(screen.getAllByRole("link", { name: /^velora ai$/i })[0]);
  return user;
}

describe("Milestone 6 Velora AI Web Flows", () => {
  vi.setConfig({ testTimeout: 15000 });

  beforeEach(() => {
    vi.restoreAllMocks();
    resetAuthBootstrapForTests();
  });

  it("shows clear unconfigured state and disables chat when API key is missing", async () => {
    vi.spyOn(veloraApiClient, "getAiStatus").mockResolvedValue({
      enabled: true,
      configured: false,
      available: false,
      provider: "gemini",
      model: "gemini-2.5-flash",
      privacyDisclosure: "Minimized financial summaries may be sent to Gemini.",
      adviceDisclaimer: "Not a licensed financial advisor.",
      suggestedQuestions: ["Analyze my spending this month"],
      unavailableReason: "Velora AI API key is not configured.",
    });

    await loginAndOpenAi();

    expect(await screen.findByText(/Velora AI API key is not configured/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/message velora ai/i)).toBeDisabled();
  });

  it("runs deterministic purchase affordability check and displays breakdown", async () => {
    vi.spyOn(veloraApiClient, "getAiStatus").mockResolvedValue({
      enabled: true,
      configured: false,
      available: false,
      provider: "gemini",
      model: "gemini-2.5-flash",
      privacyDisclosure: "Minimized financial summaries may be sent.",
      adviceDisclaimer: "Not a licensed financial advisor.",
      suggestedQuestions: [],
      unavailableReason: null,
    });
    const affordSpy = vi.spyOn(veloraApiClient, "checkAffordability").mockResolvedValue({
      purchaseAmount: "60000.00",
      description: "Laptop",
      preferredCurrency: "INR",
      status: "CAUTION",
      currentTrackedBalance: "75000.00",
      balanceAfterPurchase: "15000.00",
      remainingMonthlyBudget: "10000.00",
      expectedRemainingIncome: "0.00",
      upcomingRecurringExpenses: "8000.00",
      estimatedRemainingVariableExpenses: "4000.00",
      projectedMonthEndBalanceBefore: "63000.00",
      projectedMonthEndBalanceAfter: "3000.00",
      reasons: ["Your projected month-end balance would drop to ₹3,000, leaving a narrow safety buffer."],
      disclaimer: "Estimated balance only.",
      aiExplanation: null,
      aiExplanationAvailable: false,
    });

    const user = await loginAndOpenAi();
    await user.click(screen.getByRole("button", { name: /can i afford this\?/i }));
    await user.type(screen.getByLabelText(/purchase amount/i), "60000");
    await user.type(screen.getByLabelText(/what is it\?/i), "Laptop");
    await user.click(screen.getByRole("button", { name: /analyze purchase/i }));

    expect(affordSpy).toHaveBeenCalledWith({ amount: "60000", description: "Laptop" });
    expect(await screen.findByText(/Proceed with caution/i)).toBeInTheDocument();
    expect(screen.getByText(/₹3,000\.00/)).toBeInTheDocument();
  });
});
