import type {
  ApiResponse,
  AuthClientPlatform,
  AuthResponse,
  HealthCheckData,
  LoginPayload,
  LogoutResponse,
  RefreshTokenPayload,
  RegisterPayload,
  UpdateUserProfilePayload,
  UserProfile,
} from "@velora/shared-types";
import { normalizeBaseUrl } from "@velora/shared-utils";
import {
  authApiResponseSchema,
  logoutApiResponseSchema,
  parseHealthApiResponse,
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
}

const DEFAULT_TIMEOUT_MS = 10000;

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  includeAuth?: boolean;
  allowRefreshRetry?: boolean;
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
      if (error instanceof DOMException && error.name === "AbortError") {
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
  };
}
