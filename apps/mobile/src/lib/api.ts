import { Platform } from "react-native";
import { createVeloraApiClient, type VeloraApiClient } from "@velora/api-client";
import type { AuthResponse } from "@velora/shared-types";
import { clearRefreshToken, readRefreshToken, saveRefreshToken } from "./secureStorage";

function resolveDefaultApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (configured && configured.trim().length > 0) {
    return configured;
  }
  return Platform.OS === "android" ? "http://10.0.2.2:8085" : "http://localhost:8085";
}

let inMemoryAccessToken: string | null = null;
let sessionRefreshedHandler: ((session: AuthResponse) => void) | null = null;
let sessionExpiredHandler: (() => void) | null = null;
let demoReadOnlyHandler: ((message: string) => void) | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function registerMobileAuthCallbacks(callbacks: {
  onRefreshed: (session: AuthResponse) => void;
  onExpired: () => void;
  onDemoReadOnly?: (message: string) => void;
}): () => void {
  sessionRefreshedHandler = callbacks.onRefreshed;
  sessionExpiredHandler = callbacks.onExpired;
  demoReadOnlyHandler = callbacks.onDemoReadOnly ?? null;
  return () => {
    if (sessionRefreshedHandler === callbacks.onRefreshed) {
      sessionRefreshedHandler = null;
    }
    if (sessionExpiredHandler === callbacks.onExpired) {
      sessionExpiredHandler = null;
    }
    if (callbacks.onDemoReadOnly && demoReadOnlyHandler === callbacks.onDemoReadOnly) {
      demoReadOnlyHandler = null;
    }
  };
}

export const veloraApiClient: VeloraApiClient = createVeloraApiClient({
  baseUrl: resolveDefaultApiBaseUrl(),
  platform: "mobile",
  credentials: "omit",
  getAccessToken: () => inMemoryAccessToken,
  getRefreshToken: readRefreshToken,
  onTokensRefreshed: async (session) => {
    inMemoryAccessToken = session.accessToken;
    if (session.refreshToken) {
      await saveRefreshToken(session.refreshToken);
    }
    sessionRefreshedHandler?.(session);
  },
  onSessionExpired: async () => {
    inMemoryAccessToken = null;
    await clearRefreshToken();
    sessionExpiredHandler?.();
  },
  onDemoReadOnly: (message) => {
    demoReadOnlyHandler?.(message);
  },
});
