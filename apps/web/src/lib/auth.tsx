import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  AuthResponse,
  LoginPayload,
  RegisterPayload,
  UpdateUserProfilePayload,
  UserProfile,
} from "@velora/shared-types";
import { registerAuthCallbacks, setAccessToken, veloraApiClient } from "./api";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export interface AuthContextValue {
  status: AuthStatus;
  user: UserProfile | null;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  login: (payload: LoginPayload) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (payload: UpdateUserProfilePayload) => Promise<UserProfile>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// Deduplicates bootstrap refresh across React 19 StrictMode double-mounts so
// refresh-token rotation never triggers false reuse detection.
let initialBootstrapPromise: Promise<AuthResponse | null> | null = null;

export function resetAuthBootstrapForTests(): void {
  initialBootstrapPromise = null;
}

function runBootstrapRefresh(): Promise<AuthResponse | null> {
  if (!initialBootstrapPromise) {
    initialBootstrapPromise = veloraApiClient
      .refresh()
      .then((session) => session)
      .catch(() => null);
  }
  return initialBootstrapPromise;
}

export function AuthProvider({
  children,
  skipBootstrap = false,
}: {
  children: ReactNode;
  skipBootstrap?: boolean;
}) {
  const [status, setStatus] = useState<AuthStatus>(skipBootstrap ? "unauthenticated" : "loading");
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const applySession = useCallback((session: AuthResponse) => {
    setAccessToken(session.accessToken);
    setUser(session.user);
    setStatus("authenticated");
    setSessionNotice(null);
  }, []);

  const clearSession = useCallback((notice?: string) => {
    setAccessToken(null);
    setUser(null);
    setStatus("unauthenticated");
    if (notice) {
      setSessionNotice(notice);
    }
  }, []);

  useEffect(() => {
    return registerAuthCallbacks({
      onRefreshed: (session) => {
        applySession(session);
      },
      onExpired: () => {
        clearSession("Your session has expired. Please sign in again.");
      },
    });
  }, [applySession, clearSession]);

  useEffect(() => {
    if (skipBootstrap) {
      return;
    }

    let cancelled = false;
    void runBootstrapRefresh().then((session) => {
      if (cancelled) {
        return;
      }
      if (session) {
        applySession(session);
      } else {
        clearSession();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [applySession, clearSession, skipBootstrap]);

  const login = useCallback(
    async (payload: LoginPayload) => {
      const session = await veloraApiClient.login(payload);
      applySession(session);
    },
    [applySession]
  );

  const register = useCallback(
    async (payload: RegisterPayload) => {
      const session = await veloraApiClient.register(payload);
      applySession(session);
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    try {
      await veloraApiClient.logout();
    } catch {
      // Clear local session state even if server is unreachable.
    } finally {
      initialBootstrapPromise = Promise.resolve(null);
      clearSession();
    }
  }, [clearSession]);

  const refreshProfile = useCallback(async () => {
    const profile = await veloraApiClient.getCurrentUser();
    setUser(profile);
  }, []);

  const updateProfile = useCallback(async (payload: UpdateUserProfilePayload) => {
    const updated = await veloraApiClient.updateCurrentUser(payload);
    setUser(updated);
    return updated;
  }, []);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      sessionNotice,
      clearSessionNotice,
      login,
      register,
      logout,
      refreshProfile,
      updateProfile,
    }),
    [
      status,
      user,
      sessionNotice,
      clearSessionNotice,
      login,
      register,
      logout,
      refreshProfile,
      updateProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
