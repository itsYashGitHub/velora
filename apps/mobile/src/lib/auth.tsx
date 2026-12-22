import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Alert } from "react-native";
import type {
  AuthResponse,
  LoginPayload,
  RegisterPayload,
  UpdateUserProfilePayload,
  UserProfile,
} from "@velora/shared-types";
import { registerMobileAuthCallbacks, setAccessToken, veloraApiClient } from "./api";
import { clearRefreshToken, readRefreshToken, saveRefreshToken } from "./secureStorage";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  status: AuthStatus;
  user: UserProfile | null;
  isDemo: boolean;
  unauthRedirect: "/login" | "/register";
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  login: (payload: LoginPayload) => Promise<void>;
  loginDemo: () => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: (redirectTo?: "/login" | "/register") => Promise<void>;
  updateProfile: (payload: UpdateUserProfilePayload) => Promise<UserProfile>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

let bootstrapPromise: Promise<AuthResponse | null> | null = null;

function restoreSession(): Promise<AuthResponse | null> {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      const storedRefreshToken = await readRefreshToken();
      if (!storedRefreshToken) {
        return null;
      }
      try {
        return await veloraApiClient.refresh({ refreshToken: storedRefreshToken });
      } catch {
        await clearRefreshToken();
        return null;
      }
    })();
  }
  return bootstrapPromise;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<UserProfile | null>(null);
  const [unauthRedirect, setUnauthRedirect] = useState<"/login" | "/register">("/login");
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const applySession = useCallback(async (session: AuthResponse) => {
    setAccessToken(session.accessToken);
    if (session.refreshToken) {
      await saveRefreshToken(session.refreshToken);
    }
    setUser(session.user);
    setUnauthRedirect("/login");
    setStatus("authenticated");
    setSessionNotice(null);
  }, []);

  const clearSession = useCallback(async (notice?: string) => {
    setAccessToken(null);
    await clearRefreshToken();
    setUser(null);
    setStatus("unauthenticated");
    if (notice) {
      setSessionNotice(notice);
    }
  }, []);

  const logout = useCallback(async (redirectTo: "/login" | "/register" = "/login") => {
    try {
      const storedRefreshToken = await readRefreshToken();
      await veloraApiClient.logout(
        storedRefreshToken ? { refreshToken: storedRefreshToken } : undefined
      );
    } catch {
      // Clear local credentials even if backend is unreachable.
    } finally {
      bootstrapPromise = Promise.resolve(null);
      setUnauthRedirect(redirectTo);
      await clearSession();
    }
  }, [clearSession]);

  useEffect(() => {
    return registerMobileAuthCallbacks({
      onRefreshed: (session) => {
        void applySession(session);
      },
      onExpired: () => {
        void clearSession("Your session expired. Please sign in again.");
      },
      onDemoReadOnly: (message) => {
        Alert.alert("Demo account is read-only", message, [
          { text: "Keep exploring", style: "cancel" },
          {
            text: "Create account",
            onPress: () => {
              void logout("/register");
            },
          },
        ]);
      },
    });
  }, [applySession, clearSession, logout]);

  useEffect(() => {
    let cancelled = false;
    void restoreSession().then((session) => {
      if (cancelled) {
        return;
      }
      if (session) {
        void applySession(session);
      } else {
        void clearSession();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [applySession, clearSession]);

  const login = useCallback(
    async (payload: LoginPayload) => {
      const session = await veloraApiClient.login(payload);
      await applySession(session);
    },
    [applySession]
  );

  const loginDemo = useCallback(async () => {
    const session = await veloraApiClient.loginDemo();
    await applySession(session);
  }, [applySession]);

  const register = useCallback(
    async (payload: RegisterPayload) => {
      const session = await veloraApiClient.register(payload);
      await applySession(session);
    },
    [applySession]
  );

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
      isDemo: Boolean(user?.isDemo),
      unauthRedirect,
      sessionNotice,
      clearSessionNotice,
      login,
      loginDemo,
      register,
      logout,
      updateProfile,
    }),
    [status, user, unauthRedirect, sessionNotice, clearSessionNotice, login, loginDemo, register, logout, updateProfile]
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
