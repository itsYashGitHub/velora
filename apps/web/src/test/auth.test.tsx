import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { VeloraApiError } from "@velora/api-client";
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
  preferences: {
    preferredCurrency: "INR",
    timezone: "Asia/Kolkata",
  },
  createdAt: "2026-12-18T12:00:00Z",
  updatedAt: "2026-12-18T12:00:00Z",
};

const mockSession: AuthResponse = {
  accessToken: "mock-access-token",
  tokenType: "Bearer",
  expiresIn: 900,
  user: mockUser,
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

describe("Web Authentication Flow", () => {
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
  });

  it("redirects unauthenticated users from protected home route to /login", async () => {
    renderAt("/");
    expect(await screen.findByRole("heading", { name: /sign in to velora/i })).toBeInTheDocument();
  });

  it("validates login form inputs before submitting", async () => {
    const user = userEvent.setup();
    const loginSpy = vi.spyOn(veloraApiClient, "login");
    renderAt("/login");

    await user.type(screen.getByLabelText(/email address/i), "invalid-email");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(await screen.findByText(/please enter a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(loginSpy).not.toHaveBeenCalled();
  });

  it("validates registration form inputs including password confirmation", async () => {
    const user = userEvent.setup();
    const registerSpy = vi.spyOn(veloraApiClient, "register");
    renderAt("/register");

    await user.type(screen.getByLabelText(/full name/i), "A");
    await user.type(screen.getByLabelText(/email address/i), "bad");
    await user.type(screen.getByLabelText(/^password$/i), "short");
    await user.type(screen.getByLabelText(/confirm password/i), "mismatch");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByText(/full name must be at least 2 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/please enter a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/password must be at least 8 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument();
    expect(registerSpy).not.toHaveBeenCalled();
  });

  it("displays backend authentication error when login fails", async () => {
    const user = userEvent.setup();
    vi.spyOn(veloraApiClient, "login").mockRejectedValue(
      new VeloraApiError("Invalid email or password.", 401, "INVALID_CREDENTIALS")
    );
    renderAt("/login");

    await user.type(screen.getByLabelText(/email address/i), "aarav@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "WrongPassword1");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password.");
  });

  it("navigates to authenticated welcome shell after login and back to /login after logout", async () => {
    const user = userEvent.setup();
    vi.spyOn(veloraApiClient, "login").mockResolvedValue(mockSession);
    vi.spyOn(veloraApiClient, "logout").mockResolvedValue({ loggedOut: true });
    vi.spyOn(veloraApiClient, "getBalanceSummary").mockResolvedValue({
      configured: false,
      openingBalance: "0.00",
      openingBalanceDate: null,
      totalIncome: "0.00",
      totalExpenses: "0.00",
      trackedBalance: "0.00",
      eligibleTransactionCount: 0,
      preferredCurrency: "INR",
      disclaimer: "Estimated personal-finance tracking figure.",
    });
    renderAt("/login");

    await user.type(screen.getByLabelText(/email address/i), "aarav@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "StrongPass123");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(await screen.findByRole("heading", { name: /welcome back, aarav/i })).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: /set up your opening balance/i })
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /sign out/i }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /sign in to velora/i })).toBeInTheDocument();
    });
  });

  it("shows duplicate email API error during registration", async () => {
    const user = userEvent.setup();
    vi.spyOn(veloraApiClient, "register").mockRejectedValue(
      new VeloraApiError("An account with this email address already exists.", 409, "EMAIL_ALREADY_EXISTS")
    );
    renderAt("/register");

    await user.type(screen.getByLabelText(/full name/i), "Aarav Sharma");
    await user.type(screen.getByLabelText(/email address/i), "aarav@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "StrongPass123");
    await user.type(screen.getByLabelText(/confirm password/i), "StrongPass123");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "An account with this email address already exists."
    );
  });
});
