import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  type ComponentType,
  createContext,
  type PropsWithChildren,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";

import {
  MeadToolsApiError,
  type MeadToolsApiClient
} from "@meadtools/api-client";

import { createMobileApiClient } from "@/api/client";
import {
  clearSession as clearStoredSession,
  loadSession,
  type MobileSession,
  saveSession
} from "@/auth/session-storage";
import { createSessionHolder } from "@/auth/session-holder";
import { isAccessTokenExpired } from "@/auth/token";

type SessionContextValue = {
  session: MobileSession | null;
  status: "authenticated" | "loading" | "unauthenticated";
  /**
   * Returns a usable access token only while `userId` is the signed-in
   * account, refreshing an expired token once for concurrent callers.
   * Returns null when that account has no usable session; throws for a
   * transport failure so callers can retry later.
   */
  getAccessTokenForUser(
    userId: number,
    options?: { forceRefresh?: boolean }
  ): Promise<string | null>;
  signIn(input: { email: string; password: string }): Promise<void>;
  /** Creates a password account and signs it in on this device. */
  register(input: { email: string; password: string; public_username?: string }): Promise<void>;
  /** With `createAccount`, creates the account for a Google address that has none. */
  signInWithGoogle(idToken: string, options?: { createAccount?: boolean }): Promise<void>;
  /** Signs in with Apple (iOS); with `createAccount`, creates a missing account. */
  signInWithApple(input: {
    identityToken: string;
    authorizationCode?: string;
    nonce: string;
    createAccount?: boolean;
  }): Promise<void>;
  signOut(): Promise<void>;
};

const ApiClientContext = createContext<MeadToolsApiClient | null>(null);
const SessionContext = createContext<SessionContextValue | null>(null);

// The web workspace retains React 18 type packages while Expo uses React 19.
// Keep that type-only monorepo boundary isolated at the shared provider.
const MobileQueryClientProvider = QueryClientProvider as unknown as ComponentType<{
  children: ReactNode;
  client: QueryClient;
}>;

function SessionProvider({
  children,
  queryClient
}: PropsWithChildren<{ queryClient: QueryClient }>) {
  const [sessionHolder] = useState(createSessionHolder);
  const [session, setSession] = useState<MobileSession | null>(null);
  const [status, setStatus] =
    useState<SessionContextValue["status"]>("loading");
  const [apiClient] = useState(() =>
    createMobileApiClient(() => sessionHolder.get()?.accessToken)
  );

  const updateSession = useCallback((nextSession: MobileSession | null) => {
    sessionHolder.set(nextSession);
    setSession(nextSession);
    setStatus(nextSession ? "authenticated" : "unauthenticated");
  }, [sessionHolder]);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      let storedSession: MobileSession | null;

      try {
        storedSession = await loadSession();
      } catch {
        if (active) {
          updateSession(null);
        }
        return;
      }

      if (!active) {
        return;
      }

      if (!storedSession) {
        updateSession(null);
        return;
      }

      if (!isAccessTokenExpired(storedSession.accessToken)) {
        updateSession(storedSession);
        return;
      }

      try {
        const refreshed = await apiClient.refreshAccessToken({
          email: storedSession.email,
          refreshToken: storedSession.refreshToken
        });
        const nextSession = {
          ...storedSession,
          accessToken: refreshed.accessToken
        };

        await saveSession(nextSession);
        if (active) {
          updateSession(nextSession);
        }
      } catch (error) {
        if (error instanceof MeadToolsApiError) {
          await clearStoredSession();
        }
        if (active) {
          updateSession(null);
        }
      }
    }

    void restoreSession();

    return () => {
      active = false;
    };
  }, [apiClient, updateSession]);

  const signIn = useCallback(
    async (input: { email: string; password: string }) => {
      const response = await apiClient.login(input);
      const nextSession: MobileSession = {
        accessToken: response.accessToken,
        email: response.email,
        id: response.id,
        refreshToken: response.refreshToken,
        role: response.role
      };

      await saveSession(nextSession);
      updateSession(nextSession);
    },
    [apiClient, updateSession]
  );

  const register = useCallback(
    async (input: { email: string; password: string; public_username?: string }) => {
      const response = await apiClient.register(input);
      const nextSession: MobileSession = {
        accessToken: response.accessToken,
        email: response.email,
        id: response.id,
        refreshToken: response.refreshToken,
        role: response.role
      };

      await saveSession(nextSession);
      updateSession(nextSession);
    },
    [apiClient, updateSession]
  );

  const refreshRef = useRef<Promise<MobileSession | null> | null>(null);

  const getAccessTokenForUser = useCallback(
    async (userId: number, options?: { forceRefresh?: boolean }) => {
      const current = sessionHolder.get();
      if (!current || current.id !== userId) {
        return null;
      }
      if (
        !options?.forceRefresh &&
        !isAccessTokenExpired(current.accessToken)
      ) {
        return current.accessToken;
      }

      refreshRef.current ??= (async () => {
        try {
          const refreshed = await apiClient.refreshAccessToken({
            email: current.email,
            refreshToken: current.refreshToken
          });
          // Never apply a refresh to a session that was replaced meanwhile.
          if (sessionHolder.get() !== current) {
            return sessionHolder.get();
          }
          const nextSession = { ...current, accessToken: refreshed.accessToken };
          await saveSession(nextSession);
          updateSession(nextSession);
          return nextSession;
        } catch (error) {
          if (
            error instanceof MeadToolsApiError &&
            [400, 401, 403].includes(error.status)
          ) {
            return null;
          }
          throw error;
        } finally {
          refreshRef.current = null;
        }
      })();

      const refreshedSession = await refreshRef.current;
      return refreshedSession?.id === userId &&
        sessionHolder.get() === refreshedSession
        ? refreshedSession.accessToken
        : null;
    },
    [apiClient, sessionHolder, updateSession]
  );

  const signOut = useCallback(async () => {
    await clearStoredSession();
    queryClient.clear();
    updateSession(null);
  }, [queryClient, updateSession]);

  const signInWithGoogle = useCallback(
    async (idToken: string, options?: { createAccount?: boolean }) => {
      const response = await apiClient.signInWithGoogle(idToken, options);
      const nextSession: MobileSession = {
        accessToken: response.accessToken,
        email: response.user.email,
        id: response.user.id,
        refreshToken: response.refreshToken,
        role: response.user.role
      };

      await saveSession(nextSession);
      updateSession(nextSession);
    },
    [apiClient, updateSession]
  );

  const signInWithApple = useCallback(
    async (input: {
      identityToken: string;
      authorizationCode?: string;
      nonce: string;
      createAccount?: boolean;
    }) => {
      const response = await apiClient.signInWithApple(input);
      const nextSession: MobileSession = {
        accessToken: response.accessToken,
        email: response.user.email,
        id: response.user.id,
        refreshToken: response.refreshToken,
        role: response.user.role
      };

      await saveSession(nextSession);
      updateSession(nextSession);
    },
    [apiClient, updateSession]
  );

  return (
    <SessionContext
      value={{
        getAccessTokenForUser,
        session,
        status,
        register,
        signIn,
        signInWithApple,
        signInWithGoogle,
        signOut
      }}
    >
      <ApiClientContext value={apiClient}>{children}</ApiClientContext>
    </SessionContext>
  );
}

export function AppProviders({ children }: PropsWithChildren) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            staleTime: 30_000
          },
          mutations: {
            retry: false
          }
        }
      })
  );

  return (
    <MobileQueryClientProvider client={queryClient}>
      <SessionProvider queryClient={queryClient}>{children}</SessionProvider>
    </MobileQueryClientProvider>
  );
}

export function useApiClient() {
  const apiClient = use(ApiClientContext);

  if (!apiClient) {
    throw new Error("useApiClient must be used within AppProviders");
  }

  return apiClient;
}

export function useSession() {
  const session = use(SessionContext);

  if (!session) {
    throw new Error("useSession must be used within AppProviders");
  }

  return session;
}
