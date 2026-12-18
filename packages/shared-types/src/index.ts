export type ThemeMode = "light" | "dark" | "system";

export type PlatformTarget = "web" | "android" | "ios";

export type AuthClientPlatform = "web" | "mobile";

export type HealthStatus = "UP" | "DOWN" | "DEGRADED";

export type AccountStatus = "ACTIVE" | "SUSPENDED" | "PENDING_VERIFICATION" | "DISABLED";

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
