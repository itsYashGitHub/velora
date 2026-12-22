import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AuthResponse,
  InsightsOverviewResponse,
  NotificationItem,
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

const mockOverview: InsightsOverviewResponse = {
  yearMonth: "2026-12",
  preferredCurrency: "INR",
  unreadNotifications: 1,
  spending: {
    yearMonth: "2026-12",
    comparisonMode: "MONTH_TO_DATE",
    comparisonLabel: "Month-to-date: Dec 2026 days 1–21 vs Nov 2026 days 1–21",
    preferredCurrency: "INR",
    currentIncome: "50000.00",
    previousIncome: "50000.00",
    incomeDeltaAmount: "0.00",
    incomeDeltaPercent: "0.00",
    currentExpenses: "15000.00",
    previousExpenses: "12000.00",
    expenseDeltaAmount: "3000.00",
    expenseDeltaPercent: "25.00",
    currentSavings: "35000.00",
    previousSavings: "38000.00",
    savingsDeltaAmount: "-3000.00",
    savingsRatePercent: "70.00",
    recurringSummary: {
      monthlyRecurringIncome: "50000.00",
      monthlyEmiTotal: "8000.00",
      monthlySubscriptionTotal: "500.00",
      totalMonthlyCommitments: "8500.00",
      commitmentsPercentOfIncome: "17.00",
      activeIncomeSchedules: 1,
      activeEmiSchedules: 1,
      activeSubscriptionSchedules: 1,
    },
    categoryComparisons: [
      {
        categoryId: "c1",
        categoryName: "Food & Dining",
        currentAmount: "6000.00",
        previousAmount: "4000.00",
        deltaAmount: "2000.00",
        deltaPercent: "50.00",
        threeMonthAverage: "4200.00",
        sharePercent: "40.00",
      },
    ],
    unusualObservations: [],
    insights: [
      {
        id: "cat-increase-c1",
        category: "CATEGORY",
        title: "Food & Dining increased",
        explanation: "Your Food & Dining expenses increased by 50% (₹2,000) compared to the prior period.",
        amount: "2000.00",
        percentage: "50.00",
        comparisonPeriod: "Month-to-date: Dec 2026 days 1–21 vs Nov 2026 days 1–21",
        recommendedAction: "Review recent food & dining entries.",
        severity: "WARNING",
      },
    ],
    hasSufficientHistory: true,
  },
  projection: {
    status: "AVAILABLE",
    yearMonth: "2026-12",
    asOfDate: "2026-12-21",
    daysElapsed: 21,
    daysRemaining: 10,
    preferredCurrency: "INR",
    currentTrackedBalance: "30000.00",
    expectedRemainingIncome: "40000.00",
    expectedRemainingRecurringExpenses: "10000.00",
    estimatedRemainingVariableExpenses: "12000.00",
    projectedMonthEndBalance: "48000.00",
    dailyVariableEstimate: "1200.00",
    baselineMonthsUsed: 2,
    baselineExpenseCount: 14,
    upcomingIncomeItems: [
      {
        scheduleId: "inc-1",
        sourceType: "INCOME",
        name: "Salary",
        amount: "40000.00",
        expectedDate: "2026-12-25",
      },
    ],
    upcomingExpenseItems: [
      {
        scheduleId: "exp-1",
        sourceType: "EMI",
        name: "Car Loan",
        amount: "10000.00",
        expectedDate: "2026-12-28",
      },
    ],
    methodology: "Projected Month-End Balance = Current + Income - Recurring - Variable.",
    disclaimer: "This projection is an estimate, not a guaranteed bank balance.",
    message: "Estimated from 2 completed prior months.",
  },
  financialHealth: {
    yearMonth: "2026-12",
    comparisonMode: "MONTH_TO_DATE",
    preferredCurrency: "INR",
    savingsRate: {
      key: "savingsRate",
      label: "Savings rate",
      available: true,
      valueDisplay: "70%",
      numericValue: "70.00",
      unit: "%",
      status: "GOOD",
      explanation: "Share of recorded income remaining.",
      comparisonLabel: "Month-to-date",
    },
    budgetUtilization: {
      key: "budgetUtilization",
      label: "Budget utilization",
      available: false,
      valueDisplay: null,
      numericValue: null,
      unit: "%",
      status: "NEUTRAL",
      explanation: "Set a monthly budget to monitor pace.",
      comparisonLabel: "2026-12",
    },
    incomeVsExpenses: {
      key: "incomeVsExpenses",
      label: "Income vs expenses",
      available: true,
      valueDisplay: "₹35,000",
      numericValue: "35000.00",
      unit: "INR",
      status: "GOOD",
      explanation: "Income ₹50,000 vs expenses ₹15,000.",
      comparisonLabel: "Month-to-date",
    },
    momSpendingChange: {
      key: "momSpendingChange",
      label: "Month-over-month spending",
      available: true,
      valueDisplay: "+25%",
      numericValue: "25.00",
      unit: "%",
      status: "CAUTION",
      explanation: "Compared against ₹12,000.",
      comparisonLabel: "MTD",
    },
    recurringCommitments: {
      key: "recurringCommitments",
      label: "Recurring commitments",
      available: true,
      valueDisplay: "17%",
      numericValue: "17.00",
      unit: "%",
      status: "GOOD",
      explanation: "₹8,500/mo against ₹50,000 expected income.",
      comparisonLabel: "Active schedules",
    },
    balanceComparison: {
      key: "balanceComparison",
      label: "Tracked balance vs last month",
      available: true,
      valueDisplay: "+₹5,000",
      numericValue: "5000.00",
      unit: "INR",
      status: "GOOD",
      explanation: "Current ₹30,000 vs ₹25,000.",
      comparisonLabel: "Vs 2026-11-30",
    },
    previousMonthEndBalance: "25000.00",
    currentTrackedBalance: "30000.00",
    balanceDelta: "5000.00",
  },
};

const mockNotification: NotificationItem = {
  id: "n-1",
  type: "BUDGET_WARNING",
  title: "Monthly budget reached 80%",
  description: "You have used 82% of your 2026-12 monthly budget.",
  severity: "WARNING",
  status: "UNREAD",
  relatedEntityType: "MONTHLY_BUDGET",
  relatedEntityId: "b-1",
  createdAt: "2026-12-21T08:00:00Z",
  readAt: null,
  dismissedAt: null,
};

async function loginToDashboard() {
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
    totalExpenses: "40000.00",
    trackedBalance: "30000.00",
    eligibleTransactionCount: 10,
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
    totalExpenses: "15000.00",
    netSavings: "35000.00",
    transactionCount: 5,
    budget: {
      id: "b-1",
      yearMonth: "2026-12",
      configured: false,
      enabled: false,
      budgetAmount: "0.00",
      spentAmount: "15000.00",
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
  vi.spyOn(veloraApiClient, "getInsightsOverview").mockResolvedValue(mockOverview);
  vi.spyOn(veloraApiClient, "getUnreadNotificationCount").mockResolvedValue({ unreadCount: 1 });
  vi.spyOn(veloraApiClient, "listNotifications").mockResolvedValue({
    items: [mockNotification],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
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
  return user;
}

describe("Milestone 5 Web Flows", () => {
  vi.setConfig({ testTimeout: 15000 });

  beforeEach(() => {
    vi.restoreAllMocks();
    resetAuthBootstrapForTests();
  });

  it("displays projection breakdown, insights, and financial health indicators on /insights", async () => {
    const user = await loginToDashboard();
    await user.click(screen.getAllByRole("link", { name: /^insights$/i })[0]);

    expect(await screen.findByRole("heading", { name: /financial insights/i })).toBeInTheDocument();
    expect(screen.getAllByText("₹48,000.00").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Food & Dining increased/i)).toBeInTheDocument();
    expect(screen.getByText("Savings rate")).toBeInTheDocument();
    expect(screen.getByText("70%")).toBeInTheDocument();
  });

  it("renders unread notifications and allows marking as read on /notifications", async () => {
    const markReadSpy = vi.spyOn(veloraApiClient, "markNotificationRead").mockResolvedValue({
      ...mockNotification,
      status: "READ",
      readAt: "2026-12-21T09:00:00Z",
    });

    const user = await loginToDashboard();
    await user.click(screen.getAllByRole("link", { name: /notifications/i })[0]);

    expect(await screen.findByText("Monthly budget reached 80%")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /mark "monthly budget reached 80%" as read/i })
    );
    expect(markReadSpy).toHaveBeenCalledWith("n-1");
  });
});
