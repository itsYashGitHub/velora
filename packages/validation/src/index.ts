import { z } from "zod";
import type {
  AccountStatus,
  AffordabilityCheckPayload,
  AffordabilityResult,
  AffordabilityStatus,
  AiConversationDetail,
  AiConversationSummary,
  AiMessage,
  AiMessageRole,
  AiMonthlyReviewResponse,
  AiMonthlyReviewSummary,
  AiStatusResponse,
  ApiError,
  GenerateMonthlyReviewPayload,
  SendAiMessageResponse,
  ApiResponse,
  AuthResponse,
  BalanceSummary,
  BudgetStatus,
  Category,
  CategoryBudgetProgress,
  CategorySpendingResponse,
  CreateCategoryPayload,
  CreateFinancialProfilePayload,
  CreateRecurringExpensePayload,
  CreateRecurringIncomePayload,
  CreateTransactionPayload,
  DeleteResponse,
  DemoStatusResponse,
  FinancialProfile,
  BalanceProjectionResponse,
  CategoryComparisonItem,
  ComparisonMode,
  FinancialHealthIndicator,
  FinancialHealthResponse,
  HealthCheckData,
  InsightCategory,
  InsightSeverity,
  InsightsOverviewResponse,
  NotificationEvaluationResponse,
  NotificationItem,
  NotificationSeverity,
  NotificationStatus,
  NotificationType,
  RecurringCommitmentSummary,
  SpendingInsight,
  SpendingInsightsResponse,
  UnreadCountResponse,
  UnusualSpendingObservation,
  LoginPayload,
  LogoutResponse,
  MonthlyAnalyticsSummary,
  MonthlyBudgetProgress,
  MonthlyComparisonResponse,
  PagedResponse,
  PaymentMethod,
  ProcessDueResponse,
  RecurrenceFrequency,
  RecurringExpenseKind,
  RecurringExpenseSchedule,
  RecurringIncomeSchedule,
  RecurringScheduleStatus,
  RecurringSourceType,
  RegisterPayload,
  Transaction,
  TransactionType,
  UpcomingRecurringOverview,
  UpdateCategoryPayload,
  UpdateFinancialProfilePayload,
  UpdateTransactionPayload,
  UpdateUserProfilePayload,
  UpsertCategoryBudgetPayload,
  UpsertMonthlyBudgetPayload,
  UserProfile,
} from "@velora/shared-types";

export const healthStatusSchema = z.enum(["UP", "DOWN", "DEGRADED"]);

export const accountStatusSchema: z.ZodType<AccountStatus> = z.enum([
  "ACTIVE",
  "SUSPENDED",
  "PENDING_VERIFICATION",
  "DISABLED",
]);

export const transactionTypeSchema: z.ZodType<TransactionType> = z.enum(["INCOME", "EXPENSE"]);

export const paymentMethodSchema: z.ZodType<PaymentMethod> = z.enum([
  "CASH",
  "UPI",
  "DEBIT_CARD",
  "CREDIT_CARD",
  "BANK_TRANSFER",
  "WALLET",
  "OTHER",
]);

const MONEY_DECIMAL_REGEX = /^\d{1,17}(\.\d{1,2})?$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoCalendarDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isPositiveMoneyString(value: string): boolean {
  return !/^0+(\.0+)?$/.test(value);
}

function normalizeMoneyField(raw: string): string {
  return raw.trim().replace(/,/g, "");
}

export const nonNegativeMoneySchema = z
  .string()
  .transform(normalizeMoneyField)
  .refine((val) => val.length > 0, "Amount is required.")
  .refine(
    (val) => MONEY_DECIMAL_REGEX.test(val),
    "Enter a valid non-negative amount with up to 2 decimal places."
  );

export const positiveMoneySchema = z
  .string()
  .transform(normalizeMoneyField)
  .refine((val) => val.length > 0, "Amount is required.")
  .refine(
    (val) => MONEY_DECIMAL_REGEX.test(val),
    "Enter a valid amount with up to 2 decimal places."
  )
  .refine(isPositiveMoneyString, "Amount must be greater than zero.");

export const isoDateSchema = z
  .string()
  .trim()
  .refine(isValidIsoCalendarDate, "Enter a valid date in YYYY-MM-DD format.");

export const apiErrorSchema: z.ZodType<ApiError> = z.object({
  code: z.string(),
  message: z.string(),
  details: z.record(z.string(), z.array(z.string())).optional(),
  timestamp: z.string(),
});

export const healthCheckDataSchema: z.ZodType<HealthCheckData> = z.object({
  service: z.string(),
  status: healthStatusSchema,
  database: z.object({
    status: healthStatusSchema,
    engine: z.string(),
  }),
  version: z.string(),
  environment: z.string(),
  timestamp: z.string(),
});

export const userPreferencesSchema = z.object({
  preferredCurrency: z.string().regex(/^[A-Z]{3}$/),
  timezone: z.string().min(1).max(64),
});

export const userProfileSchema: z.ZodType<UserProfile> = z.object({
  id: z.string(),
  fullName: z.string(),
  email: z.string(),
  accountStatus: accountStatusSchema,
  preferences: userPreferencesSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  isDemo: z.boolean().optional(),
});

export const demoStatusSchema: z.ZodType<DemoStatusResponse> = z.object({
  enabled: z.boolean(),
  email: z.string().nullable(),
  fullName: z.string().nullable(),
  passwordLoginEnabled: z.boolean(),
});

export const authResponseSchema: z.ZodType<AuthResponse> = z.object({
  accessToken: z.string().min(1),
  tokenType: z.string(),
  expiresIn: z.number(),
  refreshToken: z.string().optional(),
  refreshExpiresIn: z.number().optional(),
  user: userProfileSchema,
});

export const logoutResponseSchema: z.ZodType<LogoutResponse> = z.object({
  loggedOut: z.boolean(),
});

export const deleteResponseSchema: z.ZodType<DeleteResponse> = z.object({
  deleted: z.boolean(),
});

const emailFieldSchema = z
  .string()
  .trim()
  .min(1, "Email is required.")
  .max(255, "Email must not exceed 255 characters.")
  .pipe(z.email("Please enter a valid email address."))
  .transform((value) => value.toLowerCase());

export const registerSchema: z.ZodType<RegisterPayload> = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name must not exceed 120 characters."),
  email: emailFieldSchema,
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password must not exceed 72 characters."),
});

export const registerFormSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(120, "Full name must not exceed 120 characters."),
    email: emailFieldSchema,
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(72, "Password must not exceed 72 characters."),
    confirmPassword: z.string().min(1, "Please confirm your password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const loginSchema: z.ZodType<LoginPayload> = z.object({
  email: emailFieldSchema,
  password: z
    .string()
    .min(1, "Password is required.")
    .max(72, "Password must not exceed 72 characters."),
});

export const updateProfileSchema: z.ZodType<UpdateUserProfilePayload> = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name must not exceed 120 characters.")
    .optional(),
  preferredCurrency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Preferred currency must be a 3-letter ISO code.")
    .optional(),
  timezone: z
    .string()
    .trim()
    .min(1, "Timezone is required.")
    .max(64, "Timezone must not exceed 64 characters.")
    .optional(),
});

export const categorySchema: z.ZodType<Category> = z.object({
  id: z.string(),
  name: z.string(),
  type: transactionTypeSchema,
  isSystem: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const createCategorySchema: z.ZodType<CreateCategoryPayload> = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(60, "Category name must be 60 characters or fewer."),
  type: transactionTypeSchema,
});

export const updateCategorySchema: z.ZodType<UpdateCategoryPayload> = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(60, "Category name must be 60 characters or fewer."),
});

export const financialProfileSchema: z.ZodType<FinancialProfile> = z.object({
  id: z.string(),
  openingBalance: z.string(),
  openingBalanceDate: z.string(),
  lowBalanceThreshold: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const createFinancialProfileSchema: z.ZodType<CreateFinancialProfilePayload> = z.object({
  openingBalance: nonNegativeMoneySchema,
  openingBalanceDate: isoDateSchema,
  lowBalanceThreshold: nonNegativeMoneySchema.nullable().optional(),
});

export const updateFinancialProfileSchema: z.ZodType<UpdateFinancialProfilePayload> = z
  .object({
    openingBalance: nonNegativeMoneySchema.optional(),
    openingBalanceDate: isoDateSchema.optional(),
    lowBalanceThreshold: nonNegativeMoneySchema.nullable().optional(),
    clearLowBalanceThreshold: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.openingBalance !== undefined ||
      data.openingBalanceDate !== undefined ||
      data.lowBalanceThreshold !== undefined ||
      data.clearLowBalanceThreshold !== undefined,
    {
      message: "Provide a field to update.",
    }
  );

export const balanceSummarySchema: z.ZodType<BalanceSummary> = z.object({
  configured: z.boolean(),
  openingBalance: z.string(),
  openingBalanceDate: z.string().nullable(),
  totalIncome: z.string(),
  totalExpenses: z.string(),
  trackedBalance: z.string(),
  eligibleTransactionCount: z.number(),
  preferredCurrency: z.string(),
  disclaimer: z.string(),
});

export const transactionSchema: z.ZodType<Transaction> = z.object({
  id: z.string(),
  type: transactionTypeSchema,
  amount: z.string(),
  description: z.string(),
  categoryId: z.string(),
  categoryName: z.string(),
  paymentMethod: paymentMethodSchema,
  merchantOrPayee: z.string().nullable(),
  transactionDate: z.string(),
  notes: z.string().nullable(),
  includedInBalance: z.boolean(),
  isRecurring: z.boolean().default(false),
  recurringSourceType: z.enum(["INCOME", "EMI", "SUBSCRIPTION"]).nullable().default(null),
  recurringSourceId: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const createTransactionSchema: z.ZodType<CreateTransactionPayload> = z.object({
  type: transactionTypeSchema,
  amount: positiveMoneySchema,
  description: z
    .string()
    .trim()
    .min(1, "Description is required.")
    .max(160, "Description must be 160 characters or fewer."),
  categoryId: z.string().trim().min(1, "Please select a category."),
  paymentMethod: paymentMethodSchema,
  merchantOrPayee: z
    .string()
    .trim()
    .max(120, "Merchant or payee must be 120 characters or fewer.")
    .optional(),
  transactionDate: isoDateSchema,
  notes: z.string().trim().max(500, "Notes must be 500 characters or fewer.").optional(),
});

export const updateTransactionSchema: z.ZodType<UpdateTransactionPayload> = z.object({
  type: transactionTypeSchema.optional(),
  amount: positiveMoneySchema.optional(),
  description: z
    .string()
    .trim()
    .min(1, "Description cannot be blank.")
    .max(160, "Description must be 160 characters or fewer.")
    .optional(),
  categoryId: z.string().trim().min(1, "Please select a category.").optional(),
  paymentMethod: paymentMethodSchema.optional(),
  merchantOrPayee: z
    .string()
    .trim()
    .max(120, "Merchant or payee must be 120 characters or fewer.")
    .optional(),
  transactionDate: isoDateSchema.optional(),
  notes: z.string().trim().max(500, "Notes must be 500 characters or fewer.").optional(),
});

export function createPagedResponseSchema<T>(
  itemSchema: z.ZodType<T>
): z.ZodType<PagedResponse<T>> {
  return z.object({
    items: z.array(itemSchema),
    page: z.number(),
    size: z.number(),
    totalElements: z.number(),
    totalPages: z.number(),
    hasNext: z.boolean(),
    hasPrevious: z.boolean(),
  });
}

export function createApiResponseSchema<T>(dataSchema: z.ZodType<T>): z.ZodType<ApiResponse<T>> {
  return z.object({
    success: z.boolean(),
    data: dataSchema.nullable(),
    error: apiErrorSchema.nullable(),
    timestamp: z.string(),
    path: z.string().optional(),
  });
}

export const healthApiResponseSchema = createApiResponseSchema(healthCheckDataSchema);
export const authApiResponseSchema = createApiResponseSchema(authResponseSchema);
export const userProfileApiResponseSchema = createApiResponseSchema(userProfileSchema);
export const logoutApiResponseSchema = createApiResponseSchema(logoutResponseSchema);
export const deleteApiResponseSchema = createApiResponseSchema(deleteResponseSchema);
export const categoryApiResponseSchema = createApiResponseSchema(categorySchema);
export const categoryListApiResponseSchema = createApiResponseSchema(z.array(categorySchema));
export const financialProfileApiResponseSchema = createApiResponseSchema(financialProfileSchema);
export const balanceSummaryApiResponseSchema = createApiResponseSchema(balanceSummarySchema);
export const transactionApiResponseSchema = createApiResponseSchema(transactionSchema);
export const transactionPageApiResponseSchema = createApiResponseSchema(
  createPagedResponseSchema(transactionSchema)
);

// ---- Milestone 4 Schemas ----

export const yearMonthSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Enter a valid month in YYYY-MM format.");

export const recurringStatusSchema: z.ZodType<RecurringScheduleStatus> = z.enum([
  "ACTIVE",
  "PAUSED",
  "CANCELLED",
]);
export const recurringSourceTypeSchema: z.ZodType<RecurringSourceType> = z.enum([
  "INCOME",
  "EMI",
  "SUBSCRIPTION",
]);
export const recurringExpenseKindSchema: z.ZodType<RecurringExpenseKind> = z.enum([
  "EMI",
  "SUBSCRIPTION",
]);
export const recurrenceFrequencySchema: z.ZodType<RecurrenceFrequency> = z.enum([
  "MONTHLY",
  "YEARLY",
]);
export const budgetStatusSchema: z.ZodType<BudgetStatus> = z.enum([
  "UNCONFIGURED",
  "DISABLED",
  "NORMAL",
  "WARNING",
  "EXCEEDED",
]);

export const recurringIncomeScheduleSchema: z.ZodType<RecurringIncomeSchedule> = z.object({
  id: z.string(),
  name: z.string(),
  expectedAmount: z.string(),
  categoryId: z.string(),
  categoryName: z.string(),
  expectedDayOfMonth: z.number(),
  paymentMethod: paymentMethodSchema,
  startDate: z.string(),
  endDate: z.string().nullable(),
  status: recurringStatusSchema,
  generatedCount: z.number(),
  nextExpectedDate: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const createRecurringIncomeSchema: z.ZodType<CreateRecurringIncomePayload> = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Income name is required.")
      .max(120, "Income name must be 120 characters or fewer."),
    expectedAmount: positiveMoneySchema,
    categoryId: z.string().trim().min(1, "Select an income category."),
    expectedDayOfMonth: z.coerce
      .number()
      .int("Enter a whole day number.")
      .min(1, "Day must be between 1 and 31.")
      .max(31, "Day must be between 1 and 31."),
    paymentMethod: paymentMethodSchema.optional(),
    startDate: isoDateSchema,
    endDate: isoDateSchema.optional(),
  })
  .refine((data) => !data.endDate || data.endDate >= data.startDate, {
    path: ["endDate"],
    message: "End date cannot be before start date.",
  });

export const recurringExpenseScheduleSchema: z.ZodType<RecurringExpenseSchedule> = z.object({
  id: z.string(),
  kind: recurringExpenseKindSchema,
  name: z.string(),
  merchantOrLender: z.string().nullable(),
  amount: z.string(),
  categoryId: z.string(),
  categoryName: z.string(),
  frequency: recurrenceFrequencySchema,
  expectedDayOfMonth: z.number(),
  billingMonth: z.number().nullable(),
  paymentMethod: paymentMethodSchema,
  startDate: z.string(),
  endDate: z.string().nullable(),
  totalInstallments: z.number().nullable(),
  generatedCount: z.number(),
  status: recurringStatusSchema,
  nextBillingDate: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const createRecurringExpenseSchema: z.ZodType<CreateRecurringExpensePayload> = z
  .object({
    kind: recurringExpenseKindSchema,
    name: z
      .string()
      .trim()
      .min(1, "Name is required.")
      .max(120, "Name must be 120 characters or fewer."),
    merchantOrLender: z
      .string()
      .trim()
      .max(120, "Merchant or lender must be 120 characters or fewer.")
      .optional(),
    amount: positiveMoneySchema,
    categoryId: z.string().trim().min(1, "Select an expense category."),
    frequency: recurrenceFrequencySchema.optional(),
    expectedDayOfMonth: z.coerce
      .number()
      .int("Enter a whole day number.")
      .min(1, "Day must be between 1 and 31.")
      .max(31, "Day must be between 1 and 31."),
    billingMonth: z.coerce.number().int().min(1).max(12).optional(),
    paymentMethod: paymentMethodSchema.optional(),
    startDate: isoDateSchema,
    endDate: isoDateSchema.optional(),
    totalInstallments: z.coerce.number().int().min(1, "Must be at least 1 installment.").optional(),
  })
  .refine((data) => !data.endDate || data.endDate >= data.startDate, {
    path: ["endDate"],
    message: "End date cannot be before start date.",
  })
  .refine(
    (data) =>
      (data.frequency ?? "MONTHLY") !== "YEARLY" ||
      (data.billingMonth !== undefined && data.billingMonth >= 1 && data.billingMonth <= 12),
    {
      path: ["billingMonth"],
      message: "Select a billing month for yearly subscriptions.",
    }
  );

export const upcomingRecurringOverviewSchema: z.ZodType<UpcomingRecurringOverview> = z.object({
  asOfDate: z.string(),
  timezone: z.string(),
  preferredCurrency: z.string(),
  upcomingIncome: z.array(
    z.object({
      scheduleId: z.string(),
      sourceType: recurringSourceTypeSchema,
      name: z.string(),
      merchantOrLender: z.string().nullable(),
      categoryName: z.string(),
      paymentMethod: paymentMethodSchema,
      amount: z.string(),
      expectedDate: z.string(),
    })
  ),
  upcomingExpenses: z.array(
    z.object({
      scheduleId: z.string(),
      sourceType: recurringSourceTypeSchema,
      name: z.string(),
      merchantOrLender: z.string().nullable(),
      categoryName: z.string(),
      paymentMethod: paymentMethodSchema,
      amount: z.string(),
      expectedDate: z.string(),
    })
  ),
  totalUpcomingIncome: z.string(),
  totalUpcomingExpenses: z.string(),
  disclaimer: z.string(),
});

export const processDueResponseSchema: z.ZodType<ProcessDueResponse> = z.object({
  generatedCount: z.number(),
});

export const monthlyBudgetProgressSchema: z.ZodType<MonthlyBudgetProgress> = z.object({
  id: z.string().nullable(),
  yearMonth: z.string(),
  configured: z.boolean(),
  enabled: z.boolean(),
  budgetAmount: z.string(),
  spentAmount: z.string(),
  remainingAmount: z.string(),
  exceededAmount: z.string(),
  utilizationPercent: z.string(),
  status: budgetStatusSchema,
  preferredCurrency: z.string(),
});

export const upsertMonthlyBudgetSchema: z.ZodType<UpsertMonthlyBudgetPayload> = z.object({
  yearMonth: yearMonthSchema,
  budgetAmount: nonNegativeMoneySchema,
  enabled: z.boolean().optional(),
});

export const categoryBudgetProgressSchema: z.ZodType<CategoryBudgetProgress> = z.object({
  id: z.string(),
  yearMonth: z.string(),
  categoryId: z.string(),
  categoryName: z.string(),
  budgetAmount: z.string(),
  spentAmount: z.string(),
  remainingAmount: z.string(),
  exceededAmount: z.string(),
  utilizationPercent: z.string(),
  status: budgetStatusSchema,
});

export const upsertCategoryBudgetSchema: z.ZodType<UpsertCategoryBudgetPayload> = z.object({
  yearMonth: yearMonthSchema,
  categoryId: z.string().trim().min(1, "Select an expense category."),
  budgetAmount: positiveMoneySchema,
});

export const monthlyAnalyticsSummarySchema: z.ZodType<MonthlyAnalyticsSummary> = z.object({
  yearMonth: z.string(),
  preferredCurrency: z.string(),
  totalIncome: z.string(),
  totalExpenses: z.string(),
  netSavings: z.string(),
  transactionCount: z.number(),
  budget: monthlyBudgetProgressSchema,
});

export const categorySpendingResponseSchema: z.ZodType<CategorySpendingResponse> = z.object({
  yearMonth: z.string(),
  preferredCurrency: z.string(),
  totalExpenses: z.string(),
  categories: z.array(
    z.object({
      categoryId: z.string(),
      categoryName: z.string(),
      amount: z.string(),
      percentage: z.string(),
    })
  ),
});

export const monthlyComparisonResponseSchema: z.ZodType<MonthlyComparisonResponse> = z.object({
  preferredCurrency: z.string(),
  months: z.array(
    z.object({
      yearMonth: z.string(),
      totalIncome: z.string(),
      totalExpenses: z.string(),
      netSavings: z.string(),
    })
  ),
});

export const recurringIncomeApiResponseSchema = createApiResponseSchema(recurringIncomeScheduleSchema);
export const recurringIncomeListApiResponseSchema = createApiResponseSchema(
  z.array(recurringIncomeScheduleSchema)
);
export const recurringExpenseApiResponseSchema = createApiResponseSchema(recurringExpenseScheduleSchema);
export const recurringExpenseListApiResponseSchema = createApiResponseSchema(
  z.array(recurringExpenseScheduleSchema)
);
export const upcomingRecurringApiResponseSchema = createApiResponseSchema(
  upcomingRecurringOverviewSchema
);
export const processDueApiResponseSchema = createApiResponseSchema(processDueResponseSchema);
export const monthlyBudgetApiResponseSchema = createApiResponseSchema(monthlyBudgetProgressSchema);
export const monthlyBudgetListApiResponseSchema = createApiResponseSchema(
  z.array(monthlyBudgetProgressSchema)
);
export const categoryBudgetApiResponseSchema = createApiResponseSchema(categoryBudgetProgressSchema);
export const categoryBudgetListApiResponseSchema = createApiResponseSchema(
  z.array(categoryBudgetProgressSchema)
);
export const monthlyAnalyticsSummaryApiResponseSchema = createApiResponseSchema(
  monthlyAnalyticsSummarySchema
);
export const categorySpendingApiResponseSchema = createApiResponseSchema(
  categorySpendingResponseSchema
);
export const monthlyComparisonApiResponseSchema = createApiResponseSchema(
  monthlyComparisonResponseSchema
);

// ---- Milestone 5 Schemas ----

export const insightCategorySchema: z.ZodType<InsightCategory> = z.enum([
  "COMPARISON",
  "CATEGORY",
  "RECURRING",
  "SAVINGS",
  "BUDGET",
  "UNUSUAL",
]);
export const insightSeveritySchema: z.ZodType<InsightSeverity> = z.enum([
  "INFO",
  "WARNING",
  "CRITICAL",
]);
export const comparisonModeSchema: z.ZodType<ComparisonMode> = z.enum([
  "MONTH_TO_DATE",
  "FULL_MONTH",
]);

export const spendingInsightSchema: z.ZodType<SpendingInsight> = z.object({
  id: z.string(),
  category: insightCategorySchema,
  title: z.string(),
  explanation: z.string(),
  amount: z.string().nullable(),
  percentage: z.string().nullable(),
  comparisonPeriod: z.string(),
  recommendedAction: z.string().nullable(),
  severity: insightSeveritySchema,
});

export const categoryComparisonItemSchema: z.ZodType<CategoryComparisonItem> = z.object({
  categoryId: z.string(),
  categoryName: z.string(),
  currentAmount: z.string(),
  previousAmount: z.string(),
  deltaAmount: z.string(),
  deltaPercent: z.string().nullable(),
  threeMonthAverage: z.string().nullable(),
  sharePercent: z.string(),
});

export const recurringCommitmentSummarySchema: z.ZodType<RecurringCommitmentSummary> = z.object({
  monthlyRecurringIncome: z.string(),
  monthlyEmiTotal: z.string(),
  monthlySubscriptionTotal: z.string(),
  totalMonthlyCommitments: z.string(),
  commitmentsPercentOfIncome: z.string().nullable(),
  activeIncomeSchedules: z.number(),
  activeEmiSchedules: z.number(),
  activeSubscriptionSchedules: z.number(),
});

export const unusualSpendingObservationSchema: z.ZodType<UnusualSpendingObservation> = z.object({
  categoryId: z.string(),
  categoryName: z.string(),
  observedDate: z.string(),
  observedAmount: z.string(),
  historicalAverage: z.string(),
  ratioPercent: z.string(),
  baselineMonths: z.number(),
  explanation: z.string(),
});

export const spendingInsightsResponseSchema: z.ZodType<SpendingInsightsResponse> = z.object({
  yearMonth: z.string(),
  comparisonMode: comparisonModeSchema,
  comparisonLabel: z.string(),
  preferredCurrency: z.string(),
  currentIncome: z.string(),
  previousIncome: z.string(),
  incomeDeltaAmount: z.string(),
  incomeDeltaPercent: z.string().nullable(),
  currentExpenses: z.string(),
  previousExpenses: z.string(),
  expenseDeltaAmount: z.string(),
  expenseDeltaPercent: z.string().nullable(),
  currentSavings: z.string(),
  previousSavings: z.string(),
  savingsDeltaAmount: z.string(),
  savingsRatePercent: z.string().nullable(),
  recurringSummary: recurringCommitmentSummarySchema,
  categoryComparisons: z.array(categoryComparisonItemSchema),
  unusualObservations: z.array(unusualSpendingObservationSchema),
  insights: z.array(spendingInsightSchema),
  hasSufficientHistory: z.boolean(),
});

export const balanceProjectionResponseSchema: z.ZodType<BalanceProjectionResponse> = z.object({
  status: z.enum(["AVAILABLE", "INSUFFICIENT_HISTORY", "UNCONFIGURED"]),
  yearMonth: z.string(),
  asOfDate: z.string(),
  daysElapsed: z.number(),
  daysRemaining: z.number(),
  preferredCurrency: z.string(),
  currentTrackedBalance: z.string(),
  expectedRemainingIncome: z.string(),
  expectedRemainingRecurringExpenses: z.string(),
  estimatedRemainingVariableExpenses: z.string(),
  projectedMonthEndBalance: z.string().nullable(),
  dailyVariableEstimate: z.string().nullable(),
  baselineMonthsUsed: z.number(),
  baselineExpenseCount: z.number(),
  upcomingIncomeItems: z.array(
    z.object({
      scheduleId: z.string(),
      sourceType: recurringSourceTypeSchema,
      name: z.string(),
      amount: z.string(),
      expectedDate: z.string(),
    })
  ),
  upcomingExpenseItems: z.array(
    z.object({
      scheduleId: z.string(),
      sourceType: recurringSourceTypeSchema,
      name: z.string(),
      amount: z.string(),
      expectedDate: z.string(),
    })
  ),
  methodology: z.string(),
  disclaimer: z.string(),
  message: z.string(),
});

export const financialHealthIndicatorSchema: z.ZodType<FinancialHealthIndicator> = z.object({
  key: z.string(),
  label: z.string(),
  available: z.boolean(),
  valueDisplay: z.string().nullable(),
  numericValue: z.string().nullable(),
  unit: z.string().nullable(),
  status: z.enum(["GOOD", "WATCH", "CAUTION", "NEUTRAL"]),
  explanation: z.string(),
  comparisonLabel: z.string().nullable(),
});

export const financialHealthResponseSchema: z.ZodType<FinancialHealthResponse> = z.object({
  yearMonth: z.string(),
  comparisonMode: comparisonModeSchema,
  preferredCurrency: z.string(),
  savingsRate: financialHealthIndicatorSchema,
  budgetUtilization: financialHealthIndicatorSchema,
  incomeVsExpenses: financialHealthIndicatorSchema,
  momSpendingChange: financialHealthIndicatorSchema,
  recurringCommitments: financialHealthIndicatorSchema,
  balanceComparison: financialHealthIndicatorSchema,
  previousMonthEndBalance: z.string().nullable(),
  currentTrackedBalance: z.string(),
  balanceDelta: z.string().nullable(),
});

export const insightsOverviewResponseSchema: z.ZodType<InsightsOverviewResponse> = z.object({
  yearMonth: z.string(),
  preferredCurrency: z.string(),
  spending: spendingInsightsResponseSchema,
  projection: balanceProjectionResponseSchema,
  financialHealth: financialHealthResponseSchema,
  unreadNotifications: z.number(),
});

export const notificationTypeSchema: z.ZodType<NotificationType> = z.enum([
  "BUDGET_WARNING",
  "BUDGET_EXCEEDED",
  "PROJECTED_OVERSPENDING",
  "UNUSUAL_SPENDING",
  "LOW_BALANCE",
  "UPCOMING_INCOME",
  "UPCOMING_EMI",
  "UPCOMING_SUBSCRIPTION",
  "FINANCIAL_INSIGHT",
]);

export const notificationSeveritySchema: z.ZodType<NotificationSeverity> = z.enum([
  "INFO",
  "WARNING",
  "CRITICAL",
]);

export const notificationStatusSchema: z.ZodType<NotificationStatus> = z.enum([
  "UNREAD",
  "READ",
  "DISMISSED",
]);

export const notificationItemSchema: z.ZodType<NotificationItem> = z.object({
  id: z.string(),
  type: notificationTypeSchema,
  title: z.string(),
  description: z.string(),
  severity: notificationSeveritySchema,
  status: notificationStatusSchema,
  relatedEntityType: z.string().nullable(),
  relatedEntityId: z.string().nullable(),
  createdAt: z.string(),
  readAt: z.string().nullable(),
  dismissedAt: z.string().nullable(),
});

export const unreadCountResponseSchema: z.ZodType<UnreadCountResponse> = z.object({
  unreadCount: z.number(),
});

export const notificationEvaluationResponseSchema: z.ZodType<NotificationEvaluationResponse> =
  z.object({
    createdCount: z.number(),
  });

export const spendingInsightsApiResponseSchema = createApiResponseSchema(
  spendingInsightsResponseSchema
);
export const balanceProjectionApiResponseSchema = createApiResponseSchema(
  balanceProjectionResponseSchema
);
export const financialHealthApiResponseSchema = createApiResponseSchema(
  financialHealthResponseSchema
);
export const insightsOverviewApiResponseSchema = createApiResponseSchema(
  insightsOverviewResponseSchema
);
export const notificationPageApiResponseSchema = createApiResponseSchema(
  createPagedResponseSchema(notificationItemSchema)
);
export const notificationApiResponseSchema = createApiResponseSchema(notificationItemSchema);
export const unreadCountApiResponseSchema = createApiResponseSchema(unreadCountResponseSchema);
export const notificationEvaluationApiResponseSchema = createApiResponseSchema(
  notificationEvaluationResponseSchema
);

// ---- Milestone 6: Velora AI Schemas ----

export const aiMessageRoleSchema: z.ZodType<AiMessageRole> = z.enum(["USER", "ASSISTANT"]);

export const affordabilityStatusSchema: z.ZodType<AffordabilityStatus> = z.enum([
  "COMFORTABLE",
  "CAUTION",
  "NOT_RECOMMENDED",
  "INSUFFICIENT_DATA",
]);

export const aiStatusResponseSchema: z.ZodType<AiStatusResponse> = z.object({
  enabled: z.boolean(),
  configured: z.boolean(),
  available: z.boolean(),
  provider: z.string(),
  model: z.string(),
  privacyDisclosure: z.string(),
  adviceDisclaimer: z.string(),
  suggestedQuestions: z.array(z.string()),
  unavailableReason: z.string().nullable(),
});

export const aiConversationSummarySchema: z.ZodType<AiConversationSummary> = z.object({
  id: z.string(),
  title: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const aiMessageSchema: z.ZodType<AiMessage> = z.object({
  id: z.string(),
  role: aiMessageRoleSchema,
  content: z.string(),
  metadataJson: z.string().nullable(),
  createdAt: z.string(),
});

export const aiConversationDetailSchema: z.ZodType<AiConversationDetail> = z.object({
  id: z.string(),
  title: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  messages: z.array(aiMessageSchema),
});

export const affordabilityResultSchema: z.ZodType<AffordabilityResult> = z.object({
  purchaseAmount: z.string(),
  description: z.string().nullable(),
  preferredCurrency: z.string(),
  status: affordabilityStatusSchema,
  currentTrackedBalance: z.string(),
  balanceAfterPurchase: z.string(),
  remainingMonthlyBudget: z.string().nullable(),
  expectedRemainingIncome: z.string(),
  upcomingRecurringExpenses: z.string(),
  estimatedRemainingVariableExpenses: z.string(),
  projectedMonthEndBalanceBefore: z.string().nullable(),
  projectedMonthEndBalanceAfter: z.string().nullable(),
  reasons: z.array(z.string()),
  disclaimer: z.string(),
  aiExplanation: z.string().nullable(),
  aiExplanationAvailable: z.boolean(),
});

export const affordabilityCheckSchema: z.ZodType<AffordabilityCheckPayload> = z.object({
  amount: positiveMoneySchema,
  description: z
    .string()
    .trim()
    .max(120, "Description must be 120 characters or fewer.")
    .optional(),
});

export const sendAiMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Please enter a question.")
    .max(2000, "Messages must be 2,000 characters or fewer."),
});

export const sendAiMessageResponseSchema: z.ZodType<SendAiMessageResponse> = z.object({
  conversationId: z.string(),
  conversationTitle: z.string(),
  userMessage: aiMessageSchema,
  assistantMessage: aiMessageSchema,
  affordability: affordabilityResultSchema.nullable(),
});

export const aiMonthlyReviewSummarySchema: z.ZodType<AiMonthlyReviewSummary> = z.object({
  yearMonth: z.string(),
  preferredCurrency: z.string(),
  totalIncome: z.string(),
  totalExpenses: z.string(),
  netSavings: z.string(),
  savingsRatePercent: z.string().nullable(),
  budgetAmount: z.string().nullable(),
  budgetUtilizationPercent: z.string().nullable(),
  recurringEmiTotal: z.string(),
  recurringSubscriptionTotal: z.string(),
  totalRecurringCommitments: z.string(),
  topCategories: z.array(
    z.object({
      categoryName: z.string(),
      amount: z.string(),
      sharePercent: z.string(),
    })
  ),
  highlights: z.array(z.string()),
  attentionAreas: z.array(z.string()),
  hasSufficientData: z.boolean(),
});

export const aiMonthlyReviewResponseSchema: z.ZodType<AiMonthlyReviewResponse> = z.object({
  yearMonth: z.string(),
  preferredCurrency: z.string(),
  cached: z.boolean(),
  providerUsed: z.string(),
  generatedAt: z.string(),
  summary: aiMonthlyReviewSummarySchema,
  narrative: z.string(),
  aiNarrativeAvailable: z.boolean(),
  disclaimer: z.string(),
});

export const generateMonthlyReviewSchema: z.ZodType<GenerateMonthlyReviewPayload> = z.object({
  yearMonth: yearMonthSchema,
  forceRefresh: z.boolean().optional(),
});

export const aiStatusApiResponseSchema = createApiResponseSchema(aiStatusResponseSchema);
export const aiConversationSummaryApiResponseSchema = createApiResponseSchema(
  aiConversationSummarySchema
);
export const aiConversationPageApiResponseSchema = createApiResponseSchema(
  createPagedResponseSchema(aiConversationSummarySchema)
);
export const aiConversationDetailApiResponseSchema = createApiResponseSchema(
  aiConversationDetailSchema
);
export const sendAiMessageApiResponseSchema = createApiResponseSchema(sendAiMessageResponseSchema);
export const affordabilityApiResponseSchema = createApiResponseSchema(affordabilityResultSchema);
export const aiMonthlyReviewApiResponseSchema = createApiResponseSchema(
  aiMonthlyReviewResponseSchema
);
export const demoStatusApiResponseSchema = createApiResponseSchema(demoStatusSchema);

export function parseHealthApiResponse(payload: unknown): ApiResponse<HealthCheckData> {
  return healthApiResponseSchema.parse(payload);
}

export function extractFieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !result[field]) {
      result[field] = issue.message;
    }
  }
  return result;
}
