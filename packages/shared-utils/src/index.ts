import type { PaymentMethod, ThemeMode } from "@velora/shared-types";

export const VELORA_BRAND = {
  name: "Velora",
  tagline: "Calm clarity for your personal finances.",
  milestone: "Personal Finance",
} as const;

export const VELORA_THEME_TOKENS = {
  light: {
    background: "#F7F6F2",
    surface: "#FFFFFF",
    surfaceSubtle: "#F0EEE8",
    border: "#E5E2D9",
    borderStrong: "#D5D1C6",
    textPrimary: "#242722",
    textSecondary: "#5C6058",
    textMuted: "#7A7E75",
    accent: "#5E7161",
    accentStrong: "#4F6052",
    accentSoft: "#EAEFE9",
    terracotta: "#B8785E",
    terracottaSoft: "#F5ECE7",
    positive: "#4D6B53",
    warning: "#A97A32",
    danger: "#9E4F45",
  },
  dark: {
    background: "#161815",
    surface: "#1D201C",
    surfaceSubtle: "#252923",
    border: "#2E332B",
    borderStrong: "#3D433A",
    textPrimary: "#F2F0EA",
    textSecondary: "#B9B8AF",
    textMuted: "#8C8D83",
    accent: "#8FA391",
    accentStrong: "#A2B4A4",
    accentSoft: "#242E25",
    terracotta: "#CE967E",
    terracottaSoft: "#332520",
    positive: "#8BA88E",
    warning: "#D0A75E",
    danger: "#CF7F75",
  },
} as const;

export const COMMON_CURRENCIES = [
  { code: "INR", label: "INR — Indian Rupee" },
  { code: "USD", label: "USD — US Dollar" },
  { code: "EUR", label: "EUR — Euro" },
  { code: "GBP", label: "GBP — British Pound" },
  { code: "SGD", label: "SGD — Singapore Dollar" },
  { code: "AED", label: "AED — UAE Dirham" },
  { code: "CAD", label: "CAD — Canadian Dollar" },
  { code: "AUD", label: "AUD — Australian Dollar" },
] as const;

export const COMMON_TIMEZONES = [
  "Asia/Kolkata",
  "UTC",
  "Asia/Dubai",
  "Asia/Singapore",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
] as const;

export const PAYMENT_METHODS: ReadonlyArray<{ value: PaymentMethod; label: string }> = [
  { value: "UPI", label: "UPI" },
  { value: "CASH", label: "Cash" },
  { value: "DEBIT_CARD", label: "Debit Card" },
  { value: "CREDIT_CARD", label: "Credit Card" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "WALLET", label: "Wallet" },
  { value: "OTHER", label: "Other" },
] as const;

const PAYMENT_METHOD_LABEL_MAP: Record<PaymentMethod, string> = {
  CASH: "Cash",
  UPI: "UPI",
  DEBIT_CARD: "Debit Card",
  CREDIT_CARD: "Credit Card",
  BANK_TRANSFER: "Bank Transfer",
  WALLET: "Wallet",
  OTHER: "Other",
};

const CURRENCY_PREFIX_MAP: Record<string, string> = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
  SGD: "S$",
  AED: "AED ",
  CAD: "C$",
  AUD: "A$",
};

const MONTH_ABBR = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function getPaymentMethodLabel(method: PaymentMethod): string {
  return PAYMENT_METHOD_LABEL_MAP[method] ?? method;
}

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeMoneyInput(raw: string): string {
  return raw.trim().replace(/,/g, "");
}

function groupDigitsIndian(integerDigits: string): string {
  if (integerDigits.length <= 3) {
    return integerDigits;
  }
  const lastThree = integerDigits.slice(-3);
  const rest = integerDigits.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${groupedRest},${lastThree}`;
}

function groupDigitsStandard(integerDigits: string): string {
  return integerDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * Formats an exact decimal money string using pure string manipulation (no IEEE-754 float math).
 */
export function formatCurrencyAmount(amount: string, currencyCode = "INR"): string {
  const cleaned = normalizeMoneyInput(amount);
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!match) {
    return cleaned;
  }
  const sign = match[1];
  const rawInt = match[2].replace(/^0+(?=\d)/, "");
  const rawFrac = (match[3] ?? "").slice(0, 2).padEnd(2, "0");

  const upperCurrency = currencyCode.trim().toUpperCase();
  const prefix = CURRENCY_PREFIX_MAP[upperCurrency] ?? `${upperCurrency} `;
  const groupedInt =
    upperCurrency === "INR" ? groupDigitsIndian(rawInt) : groupDigitsStandard(rawInt);

  const isZero = rawInt === "0" && rawFrac === "00";
  const resolvedSign = isZero ? "" : sign;
  return `${resolvedSign}${prefix}${groupedInt}.${rawFrac}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatShortDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return isoDate;
  }
  const year = match[1];
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthLabel = MONTH_ABBR[monthIndex];
  if (!monthLabel || day < 1 || day > 31) {
    return isoDate;
  }
  return `${day} ${monthLabel} ${year}`;
}

export function formatUtcTimestamp(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return isoTimestamp;
  }
  return parsed.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatDisplayDate(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return isoTimestamp;
  }
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function resolveThemeMode(mode: ThemeMode, systemPrefersDark: boolean): "light" | "dark" {
  if (mode === "system") {
    return systemPrefersDark ? "dark" : "light";
  }
  return mode;
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "V";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const SPENDING_CHART_COLORS = [
  "#5E7161",
  "#C58A70",
  "#7D8B99",
  "#A89368",
  "#8B7D82",
  "#6A827D",
  "#9B8A76",
  "#747E73",
  "#B0A99D",
] as const;

export const MONTH_OPTIONS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
] as const;

export function getCurrentYearMonth(): string {
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth.trim());
  if (!match) {
    return yearMonth;
  }
  const totalMonths = Number(match[1]) * 12 + (Number(match[2]) - 1) + deltaMonths;
  const newYear = Math.floor(totalMonths / 12);
  const newMonth = ((totalMonths % 12) + 12) % 12;
  return `${String(newYear).padStart(4, "0")}-${String(newMonth + 1).padStart(2, "0")}`;
}

export function formatYearMonth(yearMonth: string, short = false): string {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth.trim());
  if (!match) {
    return yearMonth;
  }
  const monthIndex = Number(match[2]) - 1;
  const label = short ? MONTH_ABBR[monthIndex] : MONTH_OPTIONS[monthIndex]?.label;
  if (!label) {
    return yearMonth;
  }
  return `${label} ${match[1]}`;
}

export function formatOrdinalDay(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return `${day}th`;
  }
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

/**
 * Parses a decimal string into a JS number ONLY for visual chart rendering (angles/bar heights).
 * Never use this for authoritative financial arithmetic.
 */
export function parseDecimalForVisual(amount: string): number {
  const parsed = Number(normalizeMoneyInput(amount));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function getRecurringSourceLabel(sourceType: "INCOME" | "EMI" | "SUBSCRIPTION"): string {
  switch (sourceType) {
    case "INCOME":
      return "Recurring Income";
    case "EMI":
      return "EMI";
    case "SUBSCRIPTION":
      return "Subscription";
  }
}

export function getNotificationTypeLabel(
  type:
    | "BUDGET_WARNING"
    | "BUDGET_EXCEEDED"
    | "PROJECTED_OVERSPENDING"
    | "UNUSUAL_SPENDING"
    | "LOW_BALANCE"
    | "UPCOMING_INCOME"
    | "UPCOMING_EMI"
    | "UPCOMING_SUBSCRIPTION"
    | "FINANCIAL_INSIGHT"
): string {
  switch (type) {
    case "BUDGET_WARNING":
      return "Budget warning";
    case "BUDGET_EXCEEDED":
      return "Budget exceeded";
    case "PROJECTED_OVERSPENDING":
      return "Projected pace";
    case "UNUSUAL_SPENDING":
      return "Unusual spending";
    case "LOW_BALANCE":
      return "Low balance";
    case "UPCOMING_INCOME":
      return "Expected income";
    case "UPCOMING_EMI":
      return "Upcoming EMI";
    case "UPCOMING_SUBSCRIPTION":
      return "Upcoming subscription";
    case "FINANCIAL_INSIGHT":
      return "Insight";
  }
}

export function getInsightCategoryLabel(
  category: "COMPARISON" | "CATEGORY" | "RECURRING" | "SAVINGS" | "BUDGET" | "UNUSUAL"
): string {
  switch (category) {
    case "COMPARISON":
      return "Comparison";
    case "CATEGORY":
      return "Category";
    case "RECURRING":
      return "Recurring";
    case "SAVINGS":
      return "Savings";
    case "BUDGET":
      return "Budget";
    case "UNUSUAL":
      return "Unusual";
  }
}

export function formatRelativeTimestamp(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return isoTimestamp;
  }
  const diffMs = Date.now() - parsed.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);
  if (diffMinutes < 1) {
    return "Just now";
  }
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) {
    return `${diffDays}d ago`;
  }
  return formatDisplayDate(isoTimestamp);
}
