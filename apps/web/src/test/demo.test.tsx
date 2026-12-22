import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { VeloraApiError } from "@velora/api-client";
import type { AuthResponse, UserProfile } from "@velora/shared-types";
import { AppRoutes } from "../App";
import { veloraApiClient } from "../lib/api";
import { AuthProvider, resetAuthBootstrapForTests } from "../lib/auth";
import { ThemeProvider } from "../lib/theme";

const demoUser: UserProfile = {
  id: "99999999-9999-4999-8999-999999999999",
  fullName: "Demo Explorer",
  email: "demo@velora.app",
  accountStatus: "ACTIVE",
  preferences: {
    preferredCurrency: "INR",
    timezone: "Asia/Kolkata",
  },
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
  isDemo: true,
};

const demoSession: AuthResponse = {
  accessToken: "demo-access-token",
  tokenType: "Bearer",
  expiresIn: 900,
  user: demoUser,
};

function renderAt(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider skipBootstrap>
          <MemoryRouter initialEntries={[initialEntry]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

describe("Read-only Demo Account UX", () => {
  vi.setConfig({ testTimeout: 15000 });

  beforeEach(() => {
    vi.restoreAllMocks();
    resetAuthBootstrapForTests();
    vi.spyOn(veloraApiClient, "getDemoStatus").mockResolvedValue({
      enabled: true,
      email: "demo@velora.app",
      fullName: "Demo Explorer",
      passwordLoginEnabled: false,
    });
    vi.spyOn(veloraApiClient, "getUnreadNotificationCount").mockResolvedValue({ unreadCount: 2 });
    vi.spyOn(veloraApiClient, "getBalanceSummary").mockResolvedValue({
      configured: true,
      openingBalance: "48500.00",
      openingBalanceDate: "2026-09-01",
      totalIncome: "185000.00",
      totalExpenses: "92000.00",
      trackedBalance: "141500.00",
      eligibleTransactionCount: 40,
      preferredCurrency: "INR",
      disclaimer: "Estimated personal-finance tracking figure.",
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
    vi.spyOn(veloraApiClient, "getMonthlyBudget").mockResolvedValue({
      id: "mb-1",
      yearMonth: "2026-12",
      configured: true,
      enabled: true,
      budgetAmount: "55000.00",
      spentAmount: "45000.00",
      remainingAmount: "10000.00",
      exceededAmount: "0.00",
      utilizationPercent: "81.82",
      status: "WARNING",
      preferredCurrency: "INR",
    });
    vi.spyOn(veloraApiClient, "getUpcomingRecurring").mockResolvedValue({
      asOfDate: "2026-12-22",
      timezone: "Asia/Kolkata",
      preferredCurrency: "INR",
      upcomingIncome: [],
      upcomingExpenses: [],
      totalUpcomingIncome: "0.00",
      totalUpcomingExpenses: "0.00",
      disclaimer: "Expected schedules.",
    });
    vi.spyOn(veloraApiClient, "getCategorySpending").mockResolvedValue({
      yearMonth: "2026-12",
      preferredCurrency: "INR",
      totalExpenses: "0.00",
      categories: [],
    });
    vi.spyOn(veloraApiClient, "listCategories").mockResolvedValue([]);
    vi.spyOn(veloraApiClient, "logout").mockResolvedValue({ loggedOut: true });
  });

  it("opens the read-only demo workspace in one click and shows the demo banner", async () => {
    const user = userEvent.setup();
    const demoSpy = vi.spyOn(veloraApiClient, "loginDemo").mockResolvedValue(demoSession);
    renderAt("/login");

    const demoBtn = await screen.findByRole("button", { name: /try live demo/i });
    expect(screen.getByText(/demo@velora.app/i)).toBeInTheDocument();

    await user.click(demoBtn);

    expect(demoSpy).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/demo mode \(read-only\)/i)).toBeInTheDocument();
  });

  it("displays the read-only modal prompt when a mutating API call returns DEMO_READ_ONLY", async () => {
    const user = userEvent.setup();
    vi.spyOn(veloraApiClient, "loginDemo").mockResolvedValue(demoSession);

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          data: null,
          error: {
            code: "DEMO_READ_ONLY",
            message: "This is a read-only demo account. Create a free account to add, edit, or delete data.",
            timestamp: "2026-12-22T18:00:00Z",
          },
          timestamp: "2026-12-22T18:00:00Z",
        }),
        { status: 403, headers: { "content-type": "application/json" } }
      )
    );

    renderAt("/login");
    await user.click(await screen.findByRole("button", { name: /try live demo/i }));
    await screen.findByText(/demo mode \(read-only\)/i);

    await act(async () => {
      await expect(
        veloraApiClient.createCategory({ name: "Test", type: "EXPENSE" })
      ).rejects.toBeInstanceOf(VeloraApiError);
    });

    expect(fetchSpy).toHaveBeenCalled();
    const dialog = await screen.findByRole("dialog", { name: /demo account is read-only/i });
    expect(dialog).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: /create free account/i }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /create your account/i })).toBeInTheDocument();
    });
  });
});
