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
  isDemo?: boolean;
}

export interface DemoStatusResponse {
  enabled: boolean;
  email: string | null;
  fullName: string | null;
  passwordLoginEnabled: boolean;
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
  lowBalanceThreshold: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFinancialProfilePayload {
  openingBalance: string;
  openingBalanceDate: string;
  lowBalanceThreshold?: string | null;
}

export interface UpdateFinancialProfilePayload {
  openingBalance?: string;
  openingBalanceDate?: string;
  lowBalanceThreshold?: string | null;
  clearLowBalanceThreshold?: boolean;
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

// ---- Milestone 5: Financial Intelligence, Projections, Health & Notifications ----

export type InsightCategory =
  | "COMPARISON"
  | "CATEGORY"
  | "RECURRING"
  | "SAVINGS"
  | "BUDGET"
  | "UNUSUAL";

export type InsightSeverity = "INFO" | "WARNING" | "CRITICAL";

export type ComparisonMode = "MONTH_TO_DATE" | "FULL_MONTH";

export interface SpendingInsight {
  id: string;
  category: InsightCategory;
  title: string;
  explanation: string;
  amount: string | null;
  percentage: string | null;
  comparisonPeriod: string;
  recommendedAction: string | null;
  severity: InsightSeverity;
}

export interface CategoryComparisonItem {
  categoryId: string;
  categoryName: string;
  currentAmount: string;
  previousAmount: string;
  deltaAmount: string;
  deltaPercent: string | null;
  threeMonthAverage: string | null;
  sharePercent: string;
}

export interface RecurringCommitmentSummary {
  monthlyRecurringIncome: string;
  monthlyEmiTotal: string;
  monthlySubscriptionTotal: string;
  totalMonthlyCommitments: string;
  commitmentsPercentOfIncome: string | null;
  activeIncomeSchedules: number;
  activeEmiSchedules: number;
  activeSubscriptionSchedules: number;
}

export interface UnusualSpendingObservation {
  categoryId: string;
  categoryName: string;
  observedDate: string;
  observedAmount: string;
  historicalAverage: string;
  ratioPercent: string;
  baselineMonths: number;
  explanation: string;
}

export interface SpendingInsightsResponse {
  yearMonth: string;
  comparisonMode: ComparisonMode;
  comparisonLabel: string;
  preferredCurrency: string;
  currentIncome: string;
  previousIncome: string;
  incomeDeltaAmount: string;
  incomeDeltaPercent: string | null;
  currentExpenses: string;
  previousExpenses: string;
  expenseDeltaAmount: string;
  expenseDeltaPercent: string | null;
  currentSavings: string;
  previousSavings: string;
  savingsDeltaAmount: string;
  savingsRatePercent: string | null;
  recurringSummary: RecurringCommitmentSummary;
  categoryComparisons: CategoryComparisonItem[];
  unusualObservations: UnusualSpendingObservation[];
  insights: SpendingInsight[];
  hasSufficientHistory: boolean;
}

export type ProjectionStatus = "AVAILABLE" | "INSUFFICIENT_HISTORY" | "UNCONFIGURED";

export interface ProjectionScheduleItem {
  scheduleId: string;
  sourceType: RecurringSourceType;
  name: string;
  amount: string;
  expectedDate: string;
}

export interface BalanceProjectionResponse {
  status: ProjectionStatus;
  yearMonth: string;
  asOfDate: string;
  daysElapsed: number;
  daysRemaining: number;
  preferredCurrency: string;
  currentTrackedBalance: string;
  expectedRemainingIncome: string;
  expectedRemainingRecurringExpenses: string;
  estimatedRemainingVariableExpenses: string;
  projectedMonthEndBalance: string | null;
  dailyVariableEstimate: string | null;
  baselineMonthsUsed: number;
  baselineExpenseCount: number;
  upcomingIncomeItems: ProjectionScheduleItem[];
  upcomingExpenseItems: ProjectionScheduleItem[];
  methodology: string;
  disclaimer: string;
  message: string;
}

export interface FinancialHealthIndicator {
  key: string;
  label: string;
  available: boolean;
  valueDisplay: string | null;
  numericValue: string | null;
  unit: string | null;
  status: "GOOD" | "WATCH" | "CAUTION" | "NEUTRAL";
  explanation: string;
  comparisonLabel: string | null;
}

export interface FinancialHealthResponse {
  yearMonth: string;
  comparisonMode: ComparisonMode;
  preferredCurrency: string;
  savingsRate: FinancialHealthIndicator;
  budgetUtilization: FinancialHealthIndicator;
  incomeVsExpenses: FinancialHealthIndicator;
  momSpendingChange: FinancialHealthIndicator;
  recurringCommitments: FinancialHealthIndicator;
  balanceComparison: FinancialHealthIndicator;
  previousMonthEndBalance: string | null;
  currentTrackedBalance: string;
  balanceDelta: string | null;
}

export interface InsightsOverviewResponse {
  yearMonth: string;
  preferredCurrency: string;
  spending: SpendingInsightsResponse;
  projection: BalanceProjectionResponse;
  financialHealth: FinancialHealthResponse;
  unreadNotifications: number;
}

export type NotificationType =
  | "BUDGET_WARNING"
  | "BUDGET_EXCEEDED"
  | "PROJECTED_OVERSPENDING"
  | "UNUSUAL_SPENDING"
  | "LOW_BALANCE"
  | "UPCOMING_INCOME"
  | "UPCOMING_EMI"
  | "UPCOMING_SUBSCRIPTION"
  | "FINANCIAL_INSIGHT";

export type NotificationSeverity = "INFO" | "WARNING" | "CRITICAL";

export type NotificationStatus = "UNREAD" | "READ" | "DISMISSED";

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  description: string;
  severity: NotificationSeverity;
  status: NotificationStatus;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  createdAt: string;
  readAt: string | null;
  dismissedAt: string | null;
}

export interface UnreadCountResponse {
  unreadCount: number;
}

export interface NotificationEvaluationResponse {
  createdCount: number;
}

// ---- Milestone 6: Velora AI Personal Financial Assistant ----

export type AiMessageRole = "USER" | "ASSISTANT";

export type AffordabilityStatus =
  | "COMFORTABLE"
  | "CAUTION"
  | "NOT_RECOMMENDED"
  | "INSUFFICIENT_DATA";

export interface AiStatusResponse {
  enabled: boolean;
  configured: boolean;
  available: boolean;
  provider: string;
  model: string;
  privacyDisclosure: string;
  adviceDisclaimer: string;
  suggestedQuestions: string[];
  unavailableReason: string | null;
}

export interface AiConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface AffordabilityResult {
  purchaseAmount: string;
  description: string | null;
  preferredCurrency: string;
  status: AffordabilityStatus;
  currentTrackedBalance: string;
  balanceAfterPurchase: string;
  remainingMonthlyBudget: string | null;
  expectedRemainingIncome: string;
  upcomingRecurringExpenses: string;
  estimatedRemainingVariableExpenses: string;
  projectedMonthEndBalanceBefore: string | null;
  projectedMonthEndBalanceAfter: string | null;
  reasons: string[];
  disclaimer: string;
  aiExplanation: string | null;
  aiExplanationAvailable: boolean;
}

export interface AffordabilityCheckPayload {
  amount: string;
  description?: string;
}

export interface AiMessage {
  id: string;
  role: AiMessageRole;
  content: string;
  metadataJson: string | null;
  createdAt: string;
}

export interface AiConversationDetail {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AiMessage[];
}

export interface SendAiMessageResponse {
  conversationId: string;
  conversationTitle: string;
  userMessage: AiMessage;
  assistantMessage: AiMessage;
  affordability: AffordabilityResult | null;
}

export interface AiMonthlyReviewSummary {
  yearMonth: string;
  preferredCurrency: string;
  totalIncome: string;
  totalExpenses: string;
  netSavings: string;
  savingsRatePercent: string | null;
  budgetAmount: string | null;
  budgetUtilizationPercent: string | null;
  recurringEmiTotal: string;
  recurringSubscriptionTotal: string;
  totalRecurringCommitments: string;
  topCategories: Array<{
    categoryName: string;
    amount: string;
    sharePercent: string;
  }>;
  highlights: string[];
  attentionAreas: string[];
  hasSufficientData: boolean;
}

export interface AiMonthlyReviewResponse {
  yearMonth: string;
  preferredCurrency: string;
  cached: boolean;
  providerUsed: string;
  generatedAt: string;
  summary: AiMonthlyReviewSummary;
  narrative: string;
  aiNarrativeAvailable: boolean;
  disclaimer: string;
}

export interface GenerateMonthlyReviewPayload {
  yearMonth: string;
  forceRefresh?: boolean;
}
