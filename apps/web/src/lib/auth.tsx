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
  isDemo: boolean;
  unauthRedirect: string;
  sessionNotice: string | null;
  demoNotice: string | null;
  clearSessionNotice: () => void;
  dismissDemoNotice: () => void;
  login: (payload: LoginPayload) => Promise<void>;
  loginDemo: () => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: (redirectTo?: string) => Promise<void>;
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
  const [unauthRedirect, setUnauthRedirect] = useState("/login");
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [demoNotice, setDemoNotice] = useState<string | null>(null);

  const applySession = useCallback((session: AuthResponse) => {
    setAccessToken(session.accessToken);
    setUser(session.user);
    setUnauthRedirect("/login");
    setStatus("authenticated");
    setSessionNotice(null);
    setDemoNotice(null);
  }, []);

  const clearSession = useCallback((notice?: string) => {
    setAccessToken(null);
    setUser(null);
    setStatus("unauthenticated");
    setDemoNotice(null);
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
      onDemoReadOnly: (message) => {
        setDemoNotice(message);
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

  const loginDemo = useCallback(async () => {
    const session = await veloraApiClient.loginDemo();
    applySession(session);
  }, [applySession]);

  const register = useCallback(
    async (payload: RegisterPayload) => {
      const session = await veloraApiClient.register(payload);
      applySession(session);
    },
    [applySession]
  );

  const logout = useCallback(async (redirectTo = "/login") => {
    try {
      await veloraApiClient.logout();
    } catch {
      // Clear local session state even if server is unreachable.
    } finally {
      initialBootstrapPromise = Promise.resolve(null);
      setUnauthRedirect(redirectTo);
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

  const dismissDemoNotice = useCallback(() => {
    setDemoNotice(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      isDemo: Boolean(user?.isDemo),
      unauthRedirect,
      sessionNotice,
      demoNotice,
      clearSessionNotice,
      dismissDemoNotice,
      login,
      loginDemo,
      register,
      logout,
      refreshProfile,
      updateProfile,
    }),
    [
      status,
      user,
      unauthRedirect,
      sessionNotice,
      demoNotice,
      clearSessionNotice,
      dismissDemoNotice,
      login,
      loginDemo,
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
