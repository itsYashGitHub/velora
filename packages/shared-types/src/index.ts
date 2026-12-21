export type ThemeMode = "light" | "dark" | "system";

export type PlatformTarget = "web" | "android" | "ios";

export type AuthClientPlatform = "web" | "mobile";

export type HealthStatus = "UP" | "DOWN" | "DEGRADED";

export type AccountStatus = "ACTIVE" | "SUSPENDED" | "PENDING_VERIFICATION" | "DISABLED";

export type TransactionType = "INCOME" | "EXPENSE";

export type PaymentMethod =
  | "CASH"
  | "UPI"
  | "DEBIT_CARD"
  | "CREDIT_CARD"
  | "BANK_TRANSFER"
  | "WALLET"
  | "OTHER";

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, string[]>;
  timestamp: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  error: ApiError | null;
  timestamp: string;
  path?: string;
}

export interface PagedResponse<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

export interface DeleteResponse {
  deleted: boolean;
}

export interface DatabaseHealth {
  status: HealthStatus;
  engine: string;
}

export interface HealthCheckData {
  service: string;
  status: HealthStatus;
  database: DatabaseHealth;
  version: string;
  environment: string;
  timestamp: string;
}

export interface UserPreferences {
  preferredCurrency: string;
  timezone: string;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  accountStatus: AccountStatus;
  preferences: UserPreferences;
  createdAt: string;
  updatedAt: string;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RefreshTokenPayload {
  refreshToken?: string;
}

export interface UpdateUserProfilePayload {
  fullName?: string;
  preferredCurrency?: string;
  timezone?: string;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  refreshToken?: string;
  refreshExpiresIn?: number;
  user: UserProfile;
}

export interface LogoutResponse {
  loggedOut: boolean;
}

export interface Category {
  id: string;
  name: string;
  type: TransactionType;
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCategoryPayload {
  name: string;
  type: TransactionType;
}

export interface UpdateCategoryPayload {
  name: string;
}

export interface FinancialProfile {
  id: string;
  openingBalance: string;
  openingBalanceDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFinancialProfilePayload {
  openingBalance: string;
  openingBalanceDate: string;
}

export interface UpdateFinancialProfilePayload {
  openingBalance?: string;
  openingBalanceDate?: string;
}

export interface BalanceSummary {
  configured: boolean;
  openingBalance: string;
  openingBalanceDate: string | null;
  totalIncome: string;
  totalExpenses: string;
  trackedBalance: string;
  eligibleTransactionCount: number;
  preferredCurrency: string;
  disclaimer: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: string;
  description: string;
  categoryId: string;
  categoryName: string;
  paymentMethod: PaymentMethod;
  merchantOrPayee: string | null;
  transactionDate: string;
  notes: string | null;
  includedInBalance: boolean;
  isRecurring: boolean;
  recurringSourceType: RecurringSourceType | null;
  recurringSourceId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTransactionPayload {
  type: TransactionType;
  amount: string;
  description: string;
  categoryId: string;
  paymentMethod: PaymentMethod;
  merchantOrPayee?: string;
  transactionDate: string;
  notes?: string;
}

export interface UpdateTransactionPayload {
  type?: TransactionType;
  amount?: string;
  description?: string;
  categoryId?: string;
  paymentMethod?: PaymentMethod;
  merchantOrPayee?: string;
  transactionDate?: string;
  notes?: string;
}

export type TransactionSortField = "transactionDate" | "amount" | "createdAt" | "description";

export interface TransactionFilters {
  type?: TransactionType;
  categoryId?: string;
  paymentMethod?: PaymentMethod;
  fromDate?: string;
  toDate?: string;
  page?: number;
  size?: number;
  sortBy?: TransactionSortField;
  sortDir?: "asc" | "desc";
}

// ---- Milestone 4: Recurring Schedules, Budgets & Analytics ----

export type RecurringScheduleStatus = "ACTIVE" | "PAUSED" | "CANCELLED";

export type RecurringSourceType = "INCOME" | "EMI" | "SUBSCRIPTION";

export type RecurringExpenseKind = "EMI" | "SUBSCRIPTION";

export type RecurrenceFrequency = "MONTHLY" | "YEARLY";

export type BudgetStatus = "UNCONFIGURED" | "DISABLED" | "NORMAL" | "WARNING" | "EXCEEDED";

export interface RecurringIncomeSchedule {
  id: string;
  name: string;
  expectedAmount: string;
  categoryId: string;
  categoryName: string;
  expectedDayOfMonth: number;
  paymentMethod: PaymentMethod;
  startDate: string;
  endDate: string | null;
  status: RecurringScheduleStatus;
  generatedCount: number;
  nextExpectedDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRecurringIncomePayload {
  name: string;
  expectedAmount: string;
  categoryId: string;
  expectedDayOfMonth: number;
  paymentMethod?: PaymentMethod;
  startDate: string;
  endDate?: string;
}

export interface UpdateRecurringIncomePayload {
  name?: string;
  expectedAmount?: string;
  categoryId?: string;
  expectedDayOfMonth?: number;
  paymentMethod?: PaymentMethod;
  startDate?: string;
  endDate?: string;
  clearEndDate?: boolean;
}

export interface RecurringExpenseSchedule {
  id: string;
  kind: RecurringExpenseKind;
  name: string;
  merchantOrLender: string | null;
  amount: string;
  categoryId: string;
  categoryName: string;
  frequency: RecurrenceFrequency;
  expectedDayOfMonth: number;
  billingMonth: number | null;
  paymentMethod: PaymentMethod;
  startDate: string;
  endDate: string | null;
  totalInstallments: number | null;
  generatedCount: number;
  status: RecurringScheduleStatus;
  nextBillingDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRecurringExpensePayload {
  kind: RecurringExpenseKind;
  name: string;
  merchantOrLender?: string;
  amount: string;
  categoryId: string;
  frequency?: RecurrenceFrequency;
  expectedDayOfMonth: number;
  billingMonth?: number;
  paymentMethod?: PaymentMethod;
  startDate: string;
  endDate?: string;
  totalInstallments?: number;
}

export interface UpdateRecurringExpensePayload {
  name?: string;
  merchantOrLender?: string;
  amount?: string;
  categoryId?: string;
  frequency?: RecurrenceFrequency;
  expectedDayOfMonth?: number;
  billingMonth?: number;
  paymentMethod?: PaymentMethod;
  startDate?: string;
  endDate?: string;
  clearEndDate?: boolean;
  totalInstallments?: number;
  clearTotalInstallments?: boolean;
}

export interface UpcomingRecurringItem {
  scheduleId: string;
  sourceType: RecurringSourceType;
  name: string;
  merchantOrLender: string | null;
  categoryName: string;
  paymentMethod: PaymentMethod;
  amount: string;
  expectedDate: string;
}

export interface UpcomingRecurringOverview {
  asOfDate: string;
  timezone: string;
  preferredCurrency: string;
  upcomingIncome: UpcomingRecurringItem[];
  upcomingExpenses: UpcomingRecurringItem[];
  totalUpcomingIncome: string;
  totalUpcomingExpenses: string;
  disclaimer: string;
}

export interface ProcessDueResponse {
  generatedCount: number;
}

export interface MonthlyBudgetProgress {
  id: string | null;
  yearMonth: string;
  configured: boolean;
  enabled: boolean;
  budgetAmount: string;
  spentAmount: string;
  remainingAmount: string;
  exceededAmount: string;
  utilizationPercent: string;
  status: BudgetStatus;
  preferredCurrency: string;
}

export interface UpsertMonthlyBudgetPayload {
  yearMonth: string;
  budgetAmount: string;
  enabled?: boolean;
}

export interface CategoryBudgetProgress {
  id: string;
  yearMonth: string;
  categoryId: string;
  categoryName: string;
  budgetAmount: string;
  spentAmount: string;
  remainingAmount: string;
  exceededAmount: string;
  utilizationPercent: string;
  status: BudgetStatus;
}

export interface UpsertCategoryBudgetPayload {
  yearMonth: string;
  categoryId: string;
  budgetAmount: string;
}

export interface MonthlyAnalyticsSummary {
  yearMonth: string;
  preferredCurrency: string;
  totalIncome: string;
  totalExpenses: string;
  netSavings: string;
  transactionCount: number;
  budget: MonthlyBudgetProgress;
}

export interface CategorySpendingItem {
  categoryId: string;
  categoryName: string;
  amount: string;
  percentage: string;
}

export interface CategorySpendingResponse {
  yearMonth: string;
  preferredCurrency: string;
  totalExpenses: string;
  categories: CategorySpendingItem[];
}

export interface MonthlyComparisonPoint {
  yearMonth: string;
  totalIncome: string;
  totalExpenses: string;
  netSavings: string;
}

export interface MonthlyComparisonResponse {
  preferredCurrency: string;
  months: MonthlyComparisonPoint[];
}
