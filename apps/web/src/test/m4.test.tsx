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

async function loginAndGo(linkName: RegExp) {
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
    openingBalanceDate: "2026-12-01",
    totalIncome: "40000.00",
    totalExpenses: "14500.00",
    trackedBalance: "45500.00",
    eligibleTransactionCount: 4,
    preferredCurrency: "INR",
    disclaimer: "Estimated balance.",
  });
  vi.spyOn(veloraApiClient, "listTransactions").mockResolvedValue({
    items: [],
    page: 0,
    size: 5,
    totalElements: 0,
    totalPages: 0,
    hasNext: false,
    hasPrevious: false,
  });
  vi.spyOn(veloraApiClient, "getMonthlyAnalyticsSummary").mockResolvedValue({
    yearMonth: "2026-12",
    preferredCurrency: "INR",
    totalIncome: "40000.00",
    totalExpenses: "14500.00",
    netSavings: "25500.00",
    transactionCount: 4,
    budget: {
      id: "b-1",
      yearMonth: "2026-12",
      configured: true,
      enabled: true,
      budgetAmount: "25000.00",
      spentAmount: "14500.00",
      remainingAmount: "10500.00",
      exceededAmount: "0.00",
      utilizationPercent: "58.00",
      status: "NORMAL",
      preferredCurrency: "INR",
    },
  });
  vi.spyOn(veloraApiClient, "getCategorySpending").mockResolvedValue({
    yearMonth: "2026-12",
    preferredCurrency: "INR",
    totalExpenses: "14500.00",
    categories: [
      { categoryId: "c1", categoryName: "Rent", amount: "10000.00", percentage: "68.97" },
      { categoryId: "c2", categoryName: "Food & Dining", amount: "4500.00", percentage: "31.03" },
    ],
  });
  vi.spyOn(veloraApiClient, "getMonthlyComparison").mockResolvedValue({
    preferredCurrency: "INR",
    months: [
      { yearMonth: "2026-11", totalIncome: "40000.00", totalExpenses: "12000.00", netSavings: "28000.00" },
      { yearMonth: "2026-12", totalIncome: "40000.00", totalExpenses: "14500.00", netSavings: "25500.00" },
    ],
  });
  vi.spyOn(veloraApiClient, "getUpcomingRecurring").mockResolvedValue({
    asOfDate: "2026-12-21",
    timezone: "Asia/Kolkata",
    preferredCurrency: "INR",
    upcomingIncome: [],
    upcomingExpenses: [],
    totalUpcomingIncome: "0.00",
    totalUpcomingExpenses: "0.00",
    disclaimer: "Velora is not connected to your bank account — expected entries only.",
  });
  vi.spyOn(veloraApiClient, "listCategories").mockResolvedValue([
    {
      id: "c1",
      name: "Rent",
      type: "EXPENSE",
      isSystem: true,
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
    },
    {
      id: "i1",
      name: "Salary",
      type: "INCOME",
      isSystem: true,
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
    },
  ]);
  vi.spyOn(veloraApiClient, "getMonthlyBudget").mockResolvedValue({
    id: "b-1",
    yearMonth: "2026-12",
    configured: true,
    enabled: true,
    budgetAmount: "25000.00",
    spentAmount: "14500.00",
    remainingAmount: "10500.00",
    exceededAmount: "0.00",
    utilizationPercent: "58.00",
    status: "NORMAL",
    preferredCurrency: "INR",
  });
  vi.spyOn(veloraApiClient, "listMonthlyBudgetHistory").mockResolvedValue([]);
  vi.spyOn(veloraApiClient, "listCategoryBudgets").mockResolvedValue([]);
  vi.spyOn(veloraApiClient, "listRecurringIncome").mockResolvedValue([]);
  vi.spyOn(veloraApiClient, "listRecurringExpenses").mockResolvedValue([]);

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
  await user.click(screen.getAllByRole("link", { name: linkName })[0]);
  return user;
}

describe("Milestone 4 Web Flows", () => {
  vi.setConfig({ testTimeout: 15000 });

  beforeEach(() => {
    vi.restoreAllMocks();
    resetAuthBootstrapForTests();
  });

  it("displays monthly budget progress bar on /budgets", async () => {
    await loginAndGo(/^budgets$/i);
    expect(await screen.findByRole("progressbar", { name: /monthly budget progress/i })).toHaveAttribute(
      "aria-valuenow",
      "58"
    );
    expect(screen.getByText(/₹10,500\.00/)).toBeInTheDocument();
  });

  it("renders spending donut chart and ranked categories on /analytics", async () => {
    await loginAndGo(/^analytics$/i);
    expect(await screen.findByRole("img", { name: /category spending donut chart/i })).toBeInTheDocument();
    expect(screen.getByText("Rent")).toBeInTheDocument();
    expect(screen.getByText("68.97%")).toBeInTheDocument();
    expect(screen.getAllByText("₹25,500.00").length).toBeGreaterThanOrEqual(1);
  });

  it("shows expected-entry disclaimer and switches tabs on /recurring", async () => {
    const user = await loginAndGo(/^recurring$/i);
    expect(await screen.findByText(/not connected to your bank account/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^subscriptions$/i }));
    expect(await screen.findByLabelText(/billing frequency/i)).toBeInTheDocument();
  });

  it("hides cancelled recurring schedules from /recurring lists", async () => {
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
      openingBalanceDate: "2026-12-01",
      totalIncome: "40000.00",
      totalExpenses: "14500.00",
      trackedBalance: "45500.00",
      eligibleTransactionCount: 4,
      preferredCurrency: "INR",
      disclaimer: "Estimated balance.",
    });
    vi.spyOn(veloraApiClient, "listTransactions").mockResolvedValue({
      items: [],
      page: 0,
      size: 5,
      totalElements: 0,
      totalPages: 0,
      hasNext: false,
      hasPrevious: false,
    });
    vi.spyOn(veloraApiClient, "getMonthlyAnalyticsSummary").mockResolvedValue({
      yearMonth: "2026-12",
      preferredCurrency: "INR",
      totalIncome: "40000.00",
      totalExpenses: "14500.00",
      netSavings: "25500.00",
      transactionCount: 4,
      budget: {
        id: "b-1",
        yearMonth: "2026-12",
        configured: false,
        enabled: false,
        budgetAmount: "0.00",
        spentAmount: "14500.00",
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
    vi.spyOn(veloraApiClient, "listCategories").mockResolvedValue([
      {
        id: "c1",
        name: "Subscriptions",
        type: "EXPENSE",
        isSystem: true,
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-01T00:00:00Z",
      },
    ]);
    vi.spyOn(veloraApiClient, "listRecurringIncome").mockResolvedValue([]);
    vi.spyOn(veloraApiClient, "listRecurringExpenses").mockResolvedValue([
      {
        id: "sub-active",
        kind: "SUBSCRIPTION",
        name: "Spotify Active",
        merchantOrLender: "Spotify",
        amount: "119.00",
        categoryId: "c1",
        categoryName: "Subscriptions",
        frequency: "MONTHLY",
        expectedDayOfMonth: 5,
        billingMonth: null,
        paymentMethod: "UPI",
        startDate: "2026-12-01",
        endDate: null,
        totalInstallments: null,
        generatedCount: 1,
        status: "ACTIVE",
        nextBillingDate: "2027-01-05",
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-01T00:00:00Z",
      },
      {
        id: "sub-cancelled",
        kind: "SUBSCRIPTION",
        name: "Old Cancelled Sub",
        merchantOrLender: "OldCo",
        amount: "499.00",
        categoryId: "c1",
        categoryName: "Subscriptions",
        frequency: "MONTHLY",
        expectedDayOfMonth: 10,
        billingMonth: null,
        paymentMethod: "UPI",
        startDate: "2026-10-01",
        endDate: null,
        totalInstallments: null,
        generatedCount: 1,
        status: "CANCELLED",
        nextBillingDate: null,
        createdAt: "2026-10-01T00:00:00Z",
        updatedAt: "2026-12-10T00:00:00Z",
      },
    ]);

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
    await user.click(screen.getAllByRole("link", { name: /^recurring$/i })[0]);
    await user.click(await screen.findByRole("button", { name: /^subscriptions$/i }));

    expect(await screen.findByText("Spotify Active")).toBeInTheDocument();
    expect(screen.queryByText("Old Cancelled Sub")).not.toBeInTheDocument();
  });
});
