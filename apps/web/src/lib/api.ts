import { createVeloraApiClient, type VeloraApiClient } from "@velora/api-client";
import type { AuthResponse } from "@velora/shared-types";

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || "http://localhost:8085";

let inMemoryAccessToken: string | null = null;
let sessionRefreshedHandler: ((session: AuthResponse) => void) | null = null;
let sessionExpiredHandler: (() => void) | null = null;
let demoReadOnlyHandler: ((message: string) => void) | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function registerAuthCallbacks(callbacks: {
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
  baseUrl: apiBaseUrl,
  platform: "web",
  credentials: "include",
  getAccessToken: () => inMemoryAccessToken,
  onTokensRefreshed: (session) => {
    inMemoryAccessToken = session.accessToken;
    sessionRefreshedHandler?.(session);
  },
  onSessionExpired: () => {
    inMemoryAccessToken = null;
    sessionExpiredHandler?.();
  },
  onDemoReadOnly: (message) => {
    demoReadOnlyHandler?.(message);
  },
});
