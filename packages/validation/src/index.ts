import { z } from "zod";
import type {
  AccountStatus,
  ApiError,
  ApiResponse,
  AuthResponse,
  HealthCheckData,
  LoginPayload,
  LogoutResponse,
  RegisterPayload,
  UpdateUserProfilePayload,
  UserProfile,
} from "@velora/shared-types";

export const healthStatusSchema = z.enum(["UP", "DOWN", "DEGRADED"]);

export const accountStatusSchema: z.ZodType<AccountStatus> = z.enum([
  "ACTIVE",
  "SUSPENDED",
  "PENDING_VERIFICATION",
  "DISABLED",
]);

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
