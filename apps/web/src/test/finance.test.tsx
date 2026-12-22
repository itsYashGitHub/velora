import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AuthResponse,
  BalanceSummary,
  Category,
  Transaction,
  UserProfile,
} from "@velora/shared-types";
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

const mockCategories: Category[] = [
  {
    id: "20000000-0000-4000-8000-000000000001",
    name: "Food & Dining",
    type: "EXPENSE",
    isSystem: true,
    createdAt: "2026-12-18T12:00:00Z",
    updatedAt: "2026-12-18T12:00:00Z",
  },
  {
    id: "10000000-0000-4000-8000-000000000001",
    name: "Salary",
    type: "INCOME",
    isSystem: true,
    createdAt: "2026-12-18T12:00:00Z",
    updatedAt: "2026-12-18T12:00:00Z",
  },
];

const configuredSummary: BalanceSummary = {
  configured: true,
  openingBalance: "20000.00",
  openingBalanceDate: "2026-12-01",
  totalIncome: "5000.00",
  totalExpenses: "2000.00",
  trackedBalance: "23000.00",
  eligibleTransactionCount: 2,
  preferredCurrency: "INR",
  disclaimer:
    "Estimated personal-finance tracking figure based on your opening balance and recorded transactions (credit-card purchases count as expenses at purchase time). Not a live bank or cash balance.",
};

const sampleTx: Transaction = {
  id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  type: "EXPENSE",
  amount: "2000.00",
  description: "Team dinner",
  categoryId: mockCategories[0].id,
  categoryName: "Food & Dining",
  paymentMethod: "CREDIT_CARD",
  merchantOrPayee: "Bistro",
  transactionDate: "2026-12-05",
  notes: null,
  includedInBalance: true,
  isRecurring: false,
  recurringSourceType: null,
  recurringSourceId: null,
  createdAt: "2026-12-05T12:00:00Z",
  updatedAt: "2026-12-05T12:00:00Z",
};

async function signInAndLand(
  summary: BalanceSummary,
  items: Transaction[] = []
) {
  const user = userEvent.setup();
  vi.spyOn(veloraApiClient, "login").mockResolvedValue(mockSession);
  vi.spyOn(veloraApiClient, "getBalanceSummary").mockResolvedValue(summary);
  vi.spyOn(veloraApiClient, "listCategories").mockResolvedValue(mockCategories);
  vi.spyOn(veloraApiClient, "listTransactions").mockResolvedValue({
    items,
    page: 0,
    size: 15,
    totalElements: items.length,
    totalPages: items.length > 0 ? 1 : 0,
    hasNext: false,
    hasPrevious: false,
  });

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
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
  return user;
}

describe("Milestone 3 Web Finance Flows", () => {
  vi.setConfig({ testTimeout: 15000 });

  beforeEach(() => {
    vi.restoreAllMocks();
    resetAuthBootstrapForTests();
    vi.spyOn(veloraApiClient, "getHealth").mockResolvedValue({
      service: "velora-backend",
      status: "UP",
      database: { status: "UP", engine: "PostgreSQL 16.16" },
      version: "0.1.0-SNAPSHOT",
      environment: "dev",
      timestamp: "2026-12-18T12:00:00Z",
    });
    vi.spyOn(veloraApiClient, "getMonthlyAnalyticsSummary").mockResolvedValue({
      yearMonth: "2026-12",
      preferredCurrency: "INR",
      totalIncome: "5000.00",
      totalExpenses: "2000.00",
      netSavings: "3000.00",
      transactionCount: 2,
      budget: {
        id: null,
        yearMonth: "2026-12",
        configured: false,
        enabled: false,
        budgetAmount: "0.00",
        spentAmount: "2000.00",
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
      asOfDate: "2026-12-21",
      timezone: "Asia/Kolkata",
      preferredCurrency: "INR",
      upcomingIncome: [],
      upcomingExpenses: [],
      totalUpcomingIncome: "0.00",
      totalUpcomingExpenses: "0.00",
      disclaimer: "Expected entries only.",
    });
  });

  it("shows onboarding card when unconfigured and submits opening balance", async () => {
    const createSpy = vi.spyOn(veloraApiClient, "createFinancialProfile").mockResolvedValue({
      id: "fp-1",
      openingBalance: "20000.00",
      openingBalanceDate: "2026-12-01",
      lowBalanceThreshold: null,
      createdAt: "2026-12-18T12:00:00Z",
      updatedAt: "2026-12-18T12:00:00Z",
    });

    const user = await signInAndLand({
      ...configuredSummary,
      configured: false,
      openingBalance: "0.00",
      openingBalanceDate: null,
      totalIncome: "0.00",
      totalExpenses: "0.00",
      trackedBalance: "0.00",
      eligibleTransactionCount: 0,
    });

    await screen.findByRole("heading", { name: /set up your opening balance/i });
    await user.type(screen.getByLabelText(/opening balance \(inr\)/i), "20000");
    await user.click(screen.getByRole("button", { name: /start tracking/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({ openingBalance: "20000" })
      );
    });
  });

  it("displays tracked balance, disclaimer, and validates Add Transaction modal", async () => {
    const createTxSpy = vi.spyOn(veloraApiClient, "createTransaction").mockResolvedValue(sampleTx);
    const user = await signInAndLand(configuredSummary, [sampleTx]);

    expect(await screen.findByText("₹23,000.00")).toBeInTheDocument();
    expect(screen.getByText(/credit-card purchases count as expenses/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /add transaction/i }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();

    // Validate required fields
    await user.click(screen.getByRole("button", { name: /add expense/i }));
    expect(await screen.findByText(/amount is required/i)).toBeInTheDocument();
    expect(screen.getByText(/description is required/i)).toBeInTheDocument();
    expect(createTxSpy).not.toHaveBeenCalled();

    // Switching to Income filters categories to Salary
    await user.click(screen.getByRole("button", { name: /^income$/i }));
    expect(await screen.findByRole("option", { name: "Salary" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Food & Dining" })).not.toBeInTheDocument();

    // Switch back to Expense and pick Credit Card to confirm guidance message
    await user.click(screen.getByRole("button", { name: /^expense$/i }));
    await user.selectOptions(screen.getByLabelText(/payment method/i), "CREDIT_CARD");
    expect(
      screen.getByText(/avoid recording the later card bill payment/i)
    ).toBeInTheDocument();
  });

  it("requires confirmation before deleting a transaction on /transactions", async () => {
    const deleteSpy = vi.spyOn(veloraApiClient, "deleteTransaction").mockResolvedValue({
      deleted: true,
    });
    const user = await signInAndLand(configuredSummary, [sampleTx]);

    await user.click(screen.getAllByRole("link", { name: /transactions/i })[0]);
    expect(await screen.findByText("Team dinner")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /delete team dinner/i }));
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    expect(deleteSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /^delete$/i }));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(sampleTx.id);
    });
  });

  it("allows deleting a transaction directly from the Overview recent list", async () => {
    const deleteSpy = vi.spyOn(veloraApiClient, "deleteTransaction").mockResolvedValue({
      deleted: true,
    });
    const user = await signInAndLand(configuredSummary, [sampleTx]);

    expect(await screen.findByText("Team dinner")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /delete team dinner/i }));
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^delete$/i }));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(sampleTx.id);
    });
  });
});
