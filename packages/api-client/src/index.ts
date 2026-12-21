import type {
  ApiResponse,
  AuthClientPlatform,
  AuthResponse,
  BalanceSummary,
  Category,
  CategoryBudgetProgress,
  CategorySpendingResponse,
  CreateCategoryPayload,
  CreateFinancialProfilePayload,
  CreateRecurringExpensePayload,
  CreateRecurringIncomePayload,
  CreateTransactionPayload,
  DeleteResponse,
  FinancialProfile,
  HealthCheckData,
  LoginPayload,
  LogoutResponse,
  MonthlyAnalyticsSummary,
  MonthlyBudgetProgress,
  MonthlyComparisonResponse,
  PagedResponse,
  ProcessDueResponse,
  RecurringExpenseKind,
  RecurringExpenseSchedule,
  RecurringIncomeSchedule,
  RefreshTokenPayload,
  RegisterPayload,
  Transaction,
  TransactionFilters,
  TransactionType,
  UpcomingRecurringOverview,
  UpdateCategoryPayload,
  UpdateFinancialProfilePayload,
  UpdateRecurringExpensePayload,
  UpdateRecurringIncomePayload,
  UpdateTransactionPayload,
  UpdateUserProfilePayload,
  UpsertCategoryBudgetPayload,
  UpsertMonthlyBudgetPayload,
  UserProfile,
} from "@velora/shared-types";
import { normalizeBaseUrl } from "@velora/shared-utils";
import {
  authApiResponseSchema,
  balanceSummaryApiResponseSchema,
  categoryApiResponseSchema,
  categoryBudgetApiResponseSchema,
  categoryBudgetListApiResponseSchema,
  categoryListApiResponseSchema,
  categorySpendingApiResponseSchema,
  deleteApiResponseSchema,
  financialProfileApiResponseSchema,
  logoutApiResponseSchema,
  monthlyAnalyticsSummaryApiResponseSchema,
  monthlyBudgetApiResponseSchema,
  monthlyBudgetListApiResponseSchema,
  monthlyComparisonApiResponseSchema,
  parseHealthApiResponse,
  processDueApiResponseSchema,
  recurringExpenseApiResponseSchema,
  recurringExpenseListApiResponseSchema,
  recurringIncomeApiResponseSchema,
  recurringIncomeListApiResponseSchema,
  transactionApiResponseSchema,
  transactionPageApiResponseSchema,
  upcomingRecurringApiResponseSchema,
  userProfileApiResponseSchema,
} from "@velora/validation";

export class VeloraApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, string[]>;

  constructor(
    message: string,
    status: number,
    code = "API_ERROR",
    details?: Record<string, string[]>
  ) {
    super(message);
    this.name = "VeloraApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface VeloraApiClientConfig {
  baseUrl: string;
  platform?: AuthClientPlatform;
  credentials?: RequestCredentials;
  timeoutMs?: number;
  getAccessToken?: () => Promise<string | null> | string | null;
  getRefreshToken?: () => Promise<string | null> | string | null;
  onTokensRefreshed?: (session: AuthResponse) => Promise<void> | void;
  onSessionExpired?: () => Promise<void> | void;
}

export interface VeloraApiClient {
  readonly baseUrl: string;
  getHealth(signal?: AbortSignal): Promise<HealthCheckData>;
  register(payload: RegisterPayload, signal?: AbortSignal): Promise<AuthResponse>;
  login(payload: LoginPayload, signal?: AbortSignal): Promise<AuthResponse>;
  refresh(payload?: RefreshTokenPayload, signal?: AbortSignal): Promise<AuthResponse>;
  logout(payload?: RefreshTokenPayload, signal?: AbortSignal): Promise<LogoutResponse>;
  getCurrentUser(signal?: AbortSignal): Promise<UserProfile>;
  updateCurrentUser(
    payload: UpdateUserProfilePayload,
    signal?: AbortSignal
  ): Promise<UserProfile>;
  createFinancialProfile(
    payload: CreateFinancialProfilePayload,
    signal?: AbortSignal
  ): Promise<FinancialProfile>;
  getFinancialProfile(signal?: AbortSignal): Promise<FinancialProfile>;
  updateFinancialProfile(
    payload: UpdateFinancialProfilePayload,
    signal?: AbortSignal
  ): Promise<FinancialProfile>;
  getBalanceSummary(signal?: AbortSignal): Promise<BalanceSummary>;
  listCategories(type?: TransactionType, signal?: AbortSignal): Promise<Category[]>;
  createCategory(payload: CreateCategoryPayload, signal?: AbortSignal): Promise<Category>;
  updateCategory(
    id: string,
    payload: UpdateCategoryPayload,
    signal?: AbortSignal
  ): Promise<Category>;
  deleteCategory(id: string, signal?: AbortSignal): Promise<DeleteResponse>;
  createTransaction(
    payload: CreateTransactionPayload,
    signal?: AbortSignal
  ): Promise<Transaction>;
  getTransaction(id: string, signal?: AbortSignal): Promise<Transaction>;
  listTransactions(
    filters?: TransactionFilters,
    signal?: AbortSignal
  ): Promise<PagedResponse<Transaction>>;
  updateTransaction(
    id: string,
    payload: UpdateTransactionPayload,
    signal?: AbortSignal
  ): Promise<Transaction>;
  deleteTransaction(id: string, signal?: AbortSignal): Promise<DeleteResponse>;
  // Recurring income
  createRecurringIncome(
    payload: CreateRecurringIncomePayload,
    signal?: AbortSignal
  ): Promise<RecurringIncomeSchedule>;
  listRecurringIncome(signal?: AbortSignal): Promise<RecurringIncomeSchedule[]>;
  updateRecurringIncome(
    id: string,
    payload: UpdateRecurringIncomePayload,
    signal?: AbortSignal
  ): Promise<RecurringIncomeSchedule>;
  pauseRecurringIncome(id: string, signal?: AbortSignal): Promise<RecurringIncomeSchedule>;
  resumeRecurringIncome(id: string, signal?: AbortSignal): Promise<RecurringIncomeSchedule>;
  cancelRecurringIncome(id: string, signal?: AbortSignal): Promise<RecurringIncomeSchedule>;
  // Recurring expenses (EMI & Subscription)
  createRecurringExpense(
    payload: CreateRecurringExpensePayload,
    signal?: AbortSignal
  ): Promise<RecurringExpenseSchedule>;
  listRecurringExpenses(
    kind?: RecurringExpenseKind,
    signal?: AbortSignal
  ): Promise<RecurringExpenseSchedule[]>;
  updateRecurringExpense(
    id: string,
    payload: UpdateRecurringExpensePayload,
    signal?: AbortSignal
  ): Promise<RecurringExpenseSchedule>;
  pauseRecurringExpense(id: string, signal?: AbortSignal): Promise<RecurringExpenseSchedule>;
  resumeRecurringExpense(id: string, signal?: AbortSignal): Promise<RecurringExpenseSchedule>;
  cancelRecurringExpense(id: string, signal?: AbortSignal): Promise<RecurringExpenseSchedule>;
  getUpcomingRecurring(days?: number, signal?: AbortSignal): Promise<UpcomingRecurringOverview>;
  processDueRecurring(signal?: AbortSignal): Promise<ProcessDueResponse>;
  // Budgets
  upsertMonthlyBudget(
    payload: UpsertMonthlyBudgetPayload,
    signal?: AbortSignal
  ): Promise<MonthlyBudgetProgress>;
  getMonthlyBudget(yearMonth?: string, signal?: AbortSignal): Promise<MonthlyBudgetProgress>;
  listMonthlyBudgetHistory(months?: number, signal?: AbortSignal): Promise<MonthlyBudgetProgress[]>;
  upsertCategoryBudget(
    payload: UpsertCategoryBudgetPayload,
    signal?: AbortSignal
  ): Promise<CategoryBudgetProgress>;
  listCategoryBudgets(
    yearMonth?: string,
    signal?: AbortSignal
  ): Promise<CategoryBudgetProgress[]>;
  deleteCategoryBudget(id: string, signal?: AbortSignal): Promise<DeleteResponse>;
  // Analytics
  getMonthlyAnalyticsSummary(
    yearMonth?: string,
    signal?: AbortSignal
  ): Promise<MonthlyAnalyticsSummary>;
  getCategorySpending(yearMonth?: string, signal?: AbortSignal): Promise<CategorySpendingResponse>;
  getMonthlyComparison(
    endYearMonth?: string,
    months?: number,
    signal?: AbortSignal
  ): Promise<MonthlyComparisonResponse>;
}

const DEFAULT_TIMEOUT_MS = 10000;

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  includeAuth?: boolean;
  allowRefreshRetry?: boolean;
}

function isAbortError(error: unknown): boolean {
  if (error instanceof Error && error.name === "AbortError") {
    return true;
  }
  return typeof DOMException !== "undefined" && error instanceof DOMException && error.name === "AbortError";
}

function buildTransactionQueryString(filters?: TransactionFilters): string {
  if (!filters) {
    return "";
  }
  const params = new URLSearchParams();
  if (filters.type) {
    params.set("type", filters.type);
  }
  if (filters.categoryId) {
    params.set("categoryId", filters.categoryId);
  }
  if (filters.paymentMethod) {
    params.set("paymentMethod", filters.paymentMethod);
  }
  if (filters.fromDate) {
    params.set("fromDate", filters.fromDate);
  }
  if (filters.toDate) {
    params.set("toDate", filters.toDate);
  }
  if (filters.page !== undefined) {
    params.set("page", String(filters.page));
  }
  if (filters.size !== undefined) {
    params.set("size", String(filters.size));
  }
  if (filters.sortBy) {
    params.set("sortBy", filters.sortBy);
  }
  if (filters.sortDir) {
    params.set("sortDir", filters.sortDir);
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export function createVeloraApiClient(config: VeloraApiClientConfig): VeloraApiClient {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const platform: AuthClientPlatform = config.platform ?? "web";
  const credentials: RequestCredentials =
    config.credentials ?? (platform === "web" ? "include" : "omit");

  let inFlightRefresh: Promise<AuthResponse | null> | null = null;

  async function executeRequest(path: string, options: RequestOptions = {}): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const onExternalAbort = () => controller.abort();
    options.signal?.addEventListener("abort", onExternalAbort, { once: true });

    try {
      const headers: Record<string, string> = {
        Accept: "application/json",
        "X-Client-Platform": platform,
      };

      if (options.body !== undefined) {
        headers["Content-Type"] = "application/json";
      }

      if (options.includeAuth && config.getAccessToken) {
        const token = await config.getAccessToken();
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
      }

      const response = await fetch(`${baseUrl}${path}`, {
        method: options.method ?? "GET",
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        credentials,
        signal: controller.signal,
      });

      if (
        response.status === 401 &&
        options.includeAuth &&
        options.allowRefreshRetry !== false &&
        config.onTokensRefreshed
      ) {
        const refreshed = await attemptSingleFlightRefresh();
        if (refreshed) {
          return executeRequest(path, { ...options, allowRefreshRetry: false });
        }
      }

      const contentType = response.headers.get("content-type") ?? "";
      const isJson = contentType.includes("application/json");
      const payload = isJson ? await response.json() : null;

      if (!response.ok) {
        const apiError = (payload as ApiResponse<unknown> | null)?.error;
        throw new VeloraApiError(
          apiError?.message ?? `Request failed with status ${response.status}`,
          response.status,
          apiError?.code ?? `HTTP_${response.status}`,
          apiError?.details
        );
      }

      return payload;
    } catch (error) {
      if (error instanceof VeloraApiError) {
        throw error;
      }
      if (isAbortError(error)) {
        throw new VeloraApiError("Request timed out or was aborted.", 0, "REQUEST_ABORTED");
      }
      const message = error instanceof Error ? error.message : "Network request failed.";
      throw new VeloraApiError(message, 0, "NETWORK_ERROR");
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onExternalAbort);
    }
  }

  async function attemptSingleFlightRefresh(): Promise<AuthResponse | null> {
    if (!inFlightRefresh) {
      inFlightRefresh = (async () => {
        try {
          let payload: RefreshTokenPayload | undefined;
          if (platform === "mobile" && config.getRefreshToken) {
            const stored = await config.getRefreshToken();
            if (!stored) {
              await config.onSessionExpired?.();
              return null;
            }
            payload = { refreshToken: stored };
          }

          const raw = await executeRequest("/api/v1/auth/refresh", {
            method: "POST",
            body: payload,
            includeAuth: false,
            allowRefreshRetry: false,
          });
          const parsed = authApiResponseSchema.parse(raw);
          if (!parsed.success || !parsed.data) {
            await config.onSessionExpired?.();
            return null;
          }
          await config.onTokensRefreshed?.(parsed.data);
          return parsed.data;
        } catch {
          await config.onSessionExpired?.();
          return null;
        } finally {
          inFlightRefresh = null;
        }
      })();
    }
    return inFlightRefresh;
  }

  function unwrap<T>(parsed: ApiResponse<T>, fallbackCode: string): T {
    if (!parsed.success || !parsed.data) {
      throw new VeloraApiError(
        parsed.error?.message ?? "The server returned an unexpected response.",
        500,
        parsed.error?.code ?? fallbackCode,
        parsed.error?.details
      );
    }
    return parsed.data;
  }

  return {
    baseUrl,
    async getHealth(signal?: AbortSignal): Promise<HealthCheckData> {
      const raw = await executeRequest("/api/v1/health", { signal, includeAuth: false });
      return unwrap(parseHealthApiResponse(raw), "HEALTH_CHECK_FAILED");
    },
    async register(payload: RegisterPayload, signal?: AbortSignal): Promise<AuthResponse> {
      const raw = await executeRequest("/api/v1/auth/register", {
        method: "POST",
        body: payload,
        signal,
        includeAuth: false,
      });
      return unwrap(authApiResponseSchema.parse(raw), "REGISTER_FAILED");
    },
    async login(payload: LoginPayload, signal?: AbortSignal): Promise<AuthResponse> {
      const raw = await executeRequest("/api/v1/auth/login", {
        method: "POST",
        body: payload,
        signal,
        includeAuth: false,
      });
      return unwrap(authApiResponseSchema.parse(raw), "LOGIN_FAILED");
    },
    async refresh(payload?: RefreshTokenPayload, signal?: AbortSignal): Promise<AuthResponse> {
      const raw = await executeRequest("/api/v1/auth/refresh", {
        method: "POST",
        body: payload,
        signal,
        includeAuth: false,
        allowRefreshRetry: false,
      });
      return unwrap(authApiResponseSchema.parse(raw), "REFRESH_FAILED");
    },
    async logout(payload?: RefreshTokenPayload, signal?: AbortSignal): Promise<LogoutResponse> {
      const raw = await executeRequest("/api/v1/auth/logout", {
        method: "POST",
        body: payload,
        signal,
        includeAuth: false,
        allowRefreshRetry: false,
      });
      return unwrap(logoutApiResponseSchema.parse(raw), "LOGOUT_FAILED");
    },
    async getCurrentUser(signal?: AbortSignal): Promise<UserProfile> {
      const raw = await executeRequest("/api/v1/users/me", {
        method: "GET",
        signal,
        includeAuth: true,
      });
      return unwrap(userProfileApiResponseSchema.parse(raw), "PROFILE_FETCH_FAILED");
    },
    async updateCurrentUser(
      payload: UpdateUserProfilePayload,
      signal?: AbortSignal
    ): Promise<UserProfile> {
      const raw = await executeRequest("/api/v1/users/me", {
        method: "PATCH",
        body: payload,
        signal,
        includeAuth: true,
      });
      return unwrap(userProfileApiResponseSchema.parse(raw), "PROFILE_UPDATE_FAILED");
    },
    async createFinancialProfile(
      payload: CreateFinancialProfilePayload,
      signal?: AbortSignal
    ): Promise<FinancialProfile> {
      const raw = await executeRequest("/api/v1/financial-profile", {
        method: "POST",
        body: payload,
        signal,
        includeAuth: true,
      });
      return unwrap(financialProfileApiResponseSchema.parse(raw), "FINANCIAL_PROFILE_CREATE_FAILED");
    },
    async getFinancialProfile(signal?: AbortSignal): Promise<FinancialProfile> {
      const raw = await executeRequest("/api/v1/financial-profile", {
        method: "GET",
        signal,
        includeAuth: true,
      });
      return unwrap(financialProfileApiResponseSchema.parse(raw), "FINANCIAL_PROFILE_FETCH_FAILED");
    },
    async updateFinancialProfile(
      payload: UpdateFinancialProfilePayload,
      signal?: AbortSignal
    ): Promise<FinancialProfile> {
      const raw = await executeRequest("/api/v1/financial-profile", {
        method: "PATCH",
        body: payload,
        signal,
        includeAuth: true,
      });
      return unwrap(financialProfileApiResponseSchema.parse(raw), "FINANCIAL_PROFILE_UPDATE_FAILED");
    },
    async getBalanceSummary(signal?: AbortSignal): Promise<BalanceSummary> {
      const raw = await executeRequest("/api/v1/financial-profile/balance", {
        method: "GET",
        signal,
        includeAuth: true,
      });
      return unwrap(balanceSummaryApiResponseSchema.parse(raw), "BALANCE_SUMMARY_FETCH_FAILED");
    },
    async listCategories(type?: TransactionType, signal?: AbortSignal): Promise<Category[]> {
      const query = type ? `?type=${encodeURIComponent(type)}` : "";
      const raw = await executeRequest(`/api/v1/categories${query}`, {
        method: "GET",
        signal,
        includeAuth: true,
      });
      return unwrap(categoryListApiResponseSchema.parse(raw), "CATEGORIES_FETCH_FAILED");
    },
    async createCategory(payload: CreateCategoryPayload, signal?: AbortSignal): Promise<Category> {
      const raw = await executeRequest("/api/v1/categories", {
        method: "POST",
        body: payload,
        signal,
        includeAuth: true,
      });
      return unwrap(categoryApiResponseSchema.parse(raw), "CATEGORY_CREATE_FAILED");
    },
    async updateCategory(
      id: string,
      payload: UpdateCategoryPayload,
      signal?: AbortSignal
    ): Promise<Category> {
      const raw = await executeRequest(`/api/v1/categories/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: payload,
        signal,
        includeAuth: true,
      });
      return unwrap(categoryApiResponseSchema.parse(raw), "CATEGORY_UPDATE_FAILED");
    },
    async deleteCategory(id: string, signal?: AbortSignal): Promise<DeleteResponse> {
      const raw = await executeRequest(`/api/v1/categories/${encodeURIComponent(id)}`, {
        method: "DELETE",
        signal,
        includeAuth: true,
      });
      return unwrap(deleteApiResponseSchema.parse(raw), "CATEGORY_DELETE_FAILED");
    },
    async createTransaction(
      payload: CreateTransactionPayload,
      signal?: AbortSignal
    ): Promise<Transaction> {
      const raw = await executeRequest("/api/v1/transactions", {
        method: "POST",
        body: payload,
        signal,
        includeAuth: true,
      });
      return unwrap(transactionApiResponseSchema.parse(raw), "TRANSACTION_CREATE_FAILED");
    },
    async getTransaction(id: string, signal?: AbortSignal): Promise<Transaction> {
      const raw = await executeRequest(`/api/v1/transactions/${encodeURIComponent(id)}`, {
        method: "GET",
        signal,
        includeAuth: true,
      });
      return unwrap(transactionApiResponseSchema.parse(raw), "TRANSACTION_FETCH_FAILED");
    },
    async listTransactions(
      filters?: TransactionFilters,
      signal?: AbortSignal
    ): Promise<PagedResponse<Transaction>> {
      const query = buildTransactionQueryString(filters);
      const raw = await executeRequest(`/api/v1/transactions${query}`, {
        method: "GET",
        signal,
        includeAuth: true,
      });
      return unwrap(transactionPageApiResponseSchema.parse(raw), "TRANSACTIONS_FETCH_FAILED");
    },
    async updateTransaction(
      id: string,
      payload: UpdateTransactionPayload,
      signal?: AbortSignal
    ): Promise<Transaction> {
      const raw = await executeRequest(`/api/v1/transactions/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: payload,
        signal,
        includeAuth: true,
      });
      return unwrap(transactionApiResponseSchema.parse(raw), "TRANSACTION_UPDATE_FAILED");
    },
    async deleteTransaction(id: string, signal?: AbortSignal): Promise<DeleteResponse> {
      const raw = await executeRequest(`/api/v1/transactions/${encodeURIComponent(id)}`, {
        method: "DELETE",
        signal,
        includeAuth: true,
      });
      return unwrap(deleteApiResponseSchema.parse(raw), "TRANSACTION_DELETE_FAILED");
    },
    async createRecurringIncome(
      payload: CreateRecurringIncomePayload,
      signal?: AbortSignal
    ): Promise<RecurringIncomeSchedule> {
      const raw = await executeRequest("/api/v1/recurring/income", {
        method: "POST",
        body: payload,
        signal,
        includeAuth: true,
      });
      return unwrap(recurringIncomeApiResponseSchema.parse(raw), "RECURRING_INCOME_CREATE_FAILED");
    },
    async listRecurringIncome(signal?: AbortSignal): Promise<RecurringIncomeSchedule[]> {
      const raw = await executeRequest("/api/v1/recurring/income", {
        method: "GET",
        signal,
        includeAuth: true,
      });
      return unwrap(recurringIncomeListApiResponseSchema.parse(raw), "RECURRING_INCOME_FETCH_FAILED");
    },
    async updateRecurringIncome(
      id: string,
      payload: UpdateRecurringIncomePayload,
      signal?: AbortSignal
    ): Promise<RecurringIncomeSchedule> {
      const raw = await executeRequest(`/api/v1/recurring/income/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: payload,
        signal,
        includeAuth: true,
      });
      return unwrap(recurringIncomeApiResponseSchema.parse(raw), "RECURRING_INCOME_UPDATE_FAILED");
    },
    async pauseRecurringIncome(id: string, signal?: AbortSignal): Promise<RecurringIncomeSchedule> {
      const raw = await executeRequest(`/api/v1/recurring/income/${encodeURIComponent(id)}/pause`, {
        method: "POST",
        signal,
        includeAuth: true,
      });
      return unwrap(recurringIncomeApiResponseSchema.parse(raw), "RECURRING_INCOME_PAUSE_FAILED");
    },
    async resumeRecurringIncome(id: string, signal?: AbortSignal): Promise<RecurringIncomeSchedule> {
      const raw = await executeRequest(`/api/v1/recurring/income/${encodeURIComponent(id)}/resume`, {
        method: "POST",
        signal,
        includeAuth: true,
      });
      return unwrap(recurringIncomeApiResponseSchema.parse(raw), "RECURRING_INCOME_RESUME_FAILED");
    },
    async cancelRecurringIncome(id: string, signal?: AbortSignal): Promise<RecurringIncomeSchedule> {
      const raw = await executeRequest(`/api/v1/recurring/income/${encodeURIComponent(id)}/cancel`, {
        method: "POST",
        signal,
        includeAuth: true,
      });
      return unwrap(recurringIncomeApiResponseSchema.parse(raw), "RECURRING_INCOME_CANCEL_FAILED");
    },
    async createRecurringExpense(
      payload: CreateRecurringExpensePayload,
      signal?: AbortSignal
    ): Promise<RecurringExpenseSchedule> {
      const raw = await executeRequest("/api/v1/recurring/expenses", {
        method: "POST",
        body: payload,
        signal,
        includeAuth: true,
      });
      return unwrap(recurringExpenseApiResponseSchema.parse(raw), "RECURRING_EXPENSE_CREATE_FAILED");
    },
    async listRecurringExpenses(
      kind?: RecurringExpenseKind,
      signal?: AbortSignal
    ): Promise<RecurringExpenseSchedule[]> {
      const qs = kind ? `?kind=${encodeURIComponent(kind)}` : "";
      const raw = await executeRequest(`/api/v1/recurring/expenses${qs}`, {
        method: "GET",
        signal,
        includeAuth: true,
      });
      return unwrap(
        recurringExpenseListApiResponseSchema.parse(raw),
        "RECURRING_EXPENSE_FETCH_FAILED"
      );
    },
    async updateRecurringExpense(
      id: string,
      payload: UpdateRecurringExpensePayload,
      signal?: AbortSignal
    ): Promise<RecurringExpenseSchedule> {
      const raw = await executeRequest(`/api/v1/recurring/expenses/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: payload,
        signal,
        includeAuth: true,
      });
      return unwrap(recurringExpenseApiResponseSchema.parse(raw), "RECURRING_EXPENSE_UPDATE_FAILED");
    },
    async pauseRecurringExpense(id: string, signal?: AbortSignal): Promise<RecurringExpenseSchedule> {
      const raw = await executeRequest(`/api/v1/recurring/expenses/${encodeURIComponent(id)}/pause`, {
        method: "POST",
        signal,
        includeAuth: true,
      });
      return unwrap(recurringExpenseApiResponseSchema.parse(raw), "RECURRING_EXPENSE_PAUSE_FAILED");
    },
    async resumeRecurringExpense(id: string, signal?: AbortSignal): Promise<RecurringExpenseSchedule> {
      const raw = await executeRequest(`/api/v1/recurring/expenses/${encodeURIComponent(id)}/resume`, {
        method: "POST",
        signal,
        includeAuth: true,
      });
      return unwrap(recurringExpenseApiResponseSchema.parse(raw), "RECURRING_EXPENSE_RESUME_FAILED");
    },
    async cancelRecurringExpense(id: string, signal?: AbortSignal): Promise<RecurringExpenseSchedule> {
      const raw = await executeRequest(`/api/v1/recurring/expenses/${encodeURIComponent(id)}/cancel`, {
        method: "POST",
        signal,
        includeAuth: true,
      });
      return unwrap(recurringExpenseApiResponseSchema.parse(raw), "RECURRING_EXPENSE_CANCEL_FAILED");
    },
    async getUpcomingRecurring(
      days = 30,
      signal?: AbortSignal
    ): Promise<UpcomingRecurringOverview> {
      const raw = await executeRequest(`/api/v1/recurring/upcoming?days=${encodeURIComponent(String(days))}`, {
        method: "GET",
        signal,
        includeAuth: true,
      });
      return unwrap(upcomingRecurringApiResponseSchema.parse(raw), "UPCOMING_RECURRING_FETCH_FAILED");
    },
    async processDueRecurring(signal?: AbortSignal): Promise<ProcessDueResponse> {
      const raw = await executeRequest("/api/v1/recurring/process-due", {
        method: "POST",
        signal,
        includeAuth: true,
      });
      return unwrap(processDueApiResponseSchema.parse(raw), "PROCESS_DUE_FAILED");
    },
    async upsertMonthlyBudget(
      payload: UpsertMonthlyBudgetPayload,
      signal?: AbortSignal
    ): Promise<MonthlyBudgetProgress> {
      const raw = await executeRequest("/api/v1/budgets/monthly", {
        method: "PUT",
        body: payload,
        signal,
        includeAuth: true,
      });
      return unwrap(monthlyBudgetApiResponseSchema.parse(raw), "MONTHLY_BUDGET_SAVE_FAILED");
    },
    async getMonthlyBudget(
      yearMonth?: string,
      signal?: AbortSignal
    ): Promise<MonthlyBudgetProgress> {
      const qs = yearMonth ? `?yearMonth=${encodeURIComponent(yearMonth)}` : "";
      const raw = await executeRequest(`/api/v1/budgets/monthly${qs}`, {
        method: "GET",
        signal,
        includeAuth: true,
      });
      return unwrap(monthlyBudgetApiResponseSchema.parse(raw), "MONTHLY_BUDGET_FETCH_FAILED");
    },
    async listMonthlyBudgetHistory(
      months = 6,
      signal?: AbortSignal
    ): Promise<MonthlyBudgetProgress[]> {
      const raw = await executeRequest(
        `/api/v1/budgets/monthly/history?months=${encodeURIComponent(String(months))}`,
        {
          method: "GET",
          signal,
          includeAuth: true,
        }
      );
      return unwrap(
        monthlyBudgetListApiResponseSchema.parse(raw),
        "MONTHLY_BUDGET_HISTORY_FETCH_FAILED"
      );
    },
    async upsertCategoryBudget(
      payload: UpsertCategoryBudgetPayload,
      signal?: AbortSignal
    ): Promise<CategoryBudgetProgress> {
      const raw = await executeRequest("/api/v1/budgets/categories", {
        method: "PUT",
        body: payload,
        signal,
        includeAuth: true,
      });
      return unwrap(categoryBudgetApiResponseSchema.parse(raw), "CATEGORY_BUDGET_SAVE_FAILED");
    },
    async listCategoryBudgets(
      yearMonth?: string,
      signal?: AbortSignal
    ): Promise<CategoryBudgetProgress[]> {
      const qs = yearMonth ? `?yearMonth=${encodeURIComponent(yearMonth)}` : "";
      const raw = await executeRequest(`/api/v1/budgets/categories${qs}`, {
        method: "GET",
        signal,
        includeAuth: true,
      });
      return unwrap(
        categoryBudgetListApiResponseSchema.parse(raw),
        "CATEGORY_BUDGET_FETCH_FAILED"
      );
    },
    async deleteCategoryBudget(id: string, signal?: AbortSignal): Promise<DeleteResponse> {
      const raw = await executeRequest(`/api/v1/budgets/categories/${encodeURIComponent(id)}`, {
        method: "DELETE",
        signal,
        includeAuth: true,
      });
      return unwrap(deleteApiResponseSchema.parse(raw), "CATEGORY_BUDGET_DELETE_FAILED");
    },
    async getMonthlyAnalyticsSummary(
      yearMonth?: string,
      signal?: AbortSignal
    ): Promise<MonthlyAnalyticsSummary> {
      const qs = yearMonth ? `?yearMonth=${encodeURIComponent(yearMonth)}` : "";
      const raw = await executeRequest(`/api/v1/analytics/monthly-summary${qs}`, {
        method: "GET",
        signal,
        includeAuth: true,
      });
      return unwrap(
        monthlyAnalyticsSummaryApiResponseSchema.parse(raw),
        "ANALYTICS_SUMMARY_FETCH_FAILED"
      );
    },
    async getCategorySpending(
      yearMonth?: string,
      signal?: AbortSignal
    ): Promise<CategorySpendingResponse> {
      const qs = yearMonth ? `?yearMonth=${encodeURIComponent(yearMonth)}` : "";
      const raw = await executeRequest(`/api/v1/analytics/category-spending${qs}`, {
        method: "GET",
        signal,
        includeAuth: true,
      });
      return unwrap(
        categorySpendingApiResponseSchema.parse(raw),
        "CATEGORY_SPENDING_FETCH_FAILED"
      );
    },
    async getMonthlyComparison(
      endYearMonth?: string,
      months = 6,
      signal?: AbortSignal
    ): Promise<MonthlyComparisonResponse> {
      const params = new URLSearchParams();
      if (endYearMonth) {
        params.set("endYearMonth", endYearMonth);
      }
      params.set("months", String(months));
      const raw = await executeRequest(`/api/v1/analytics/monthly-comparison?${params.toString()}`, {
        method: "GET",
        signal,
        includeAuth: true,
      });
      return unwrap(
        monthlyComparisonApiResponseSchema.parse(raw),
        "MONTHLY_COMPARISON_FETCH_FAILED"
      );
    },
  };
}
