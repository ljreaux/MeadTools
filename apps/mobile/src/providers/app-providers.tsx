import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  type ComponentType,
  createContext,
  type PropsWithChildren,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useState
} from "react";

import {
  MeadToolsApiError,
  type MeadToolsApiClient
} from "@meadtools/api-client";

import { createMobileApiClient } from "@/api/client";
import {
  clearSession,
  loadSession,
  type MobileSession,
  saveSession
} from "@/auth/session-storage";
import { createSessionManager } from "@/auth/session-manager";
import { isAccessTokenExpired } from "@/auth/token";

import { useRetryFailedQueries } from "./retry-failed-queries";

type SessionContextValue = {
  session: MobileSession | null;
  status: "authenticated" | "loading" | "unauthenticated";
  /** The server refused this account's session, so it has to sign in again. */
  sessionExpired: boolean;
  /** The account chose to sign out on this run, rather than its session expiring. */
  leftAccount: boolean;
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
  register(input: {
    email: string;
    password: string;
    public_username?: string;
  }): Promise<void>;
  /** With `createAccount`, creates the account for a Google address that has none. */
  signInWithGoogle(
    idToken: string,
    options?: { createAccount?: boolean }
  ): Promise<void>;
  /** Signs in with Apple (iOS); with `createAccount`, creates a missing account. */
  signInWithApple(input: {
    identityToken: string;
    authorizationCode?: string;
    nonce: string;
    createAccount?: boolean;
  }): Promise<void>;
  /** With `expired`, sign-in opens afterwards so the account can come back. */
  signOut(options?: { expired?: boolean }): Promise<void>;
  /** Whether the last account has to sign in again; true only once. */
  takeSignInPrompt(): boolean;
};

const ApiClientContext = createContext<MeadToolsApiClient | null>(null);
const SessionContext = createContext<SessionContextValue | null>(null);

// The web workspace retains React 18 type packages while Expo uses React 19.
// Keep that type-only monorepo boundary isolated at the shared provider.
const MobileQueryClientProvider =
  QueryClientProvider as unknown as ComponentType<{
    children: ReactNode;
    client: QueryClient;
  }>;

type AccountResponse = { accessToken: string; refreshToken: string };
type AccountUser = { email: string; id: number; role: string | null };

const mobileSession = (
  tokens: AccountResponse,
  user: AccountUser
): MobileSession => ({
  accessToken: tokens.accessToken,
  email: user.email,
  id: user.id,
  refreshToken: tokens.refreshToken,
  role: user.role
});

function SessionProvider({
  children,
  queryClient
}: PropsWithChildren<{ queryClient: QueryClient }>) {
  const [session, setSession] = useState<MobileSession | null>(null);
  const [status, setStatus] =
    useState<SessionContextValue["status"]>("loading");
  const [leftAccount, setLeftAccount] = useState(false);
  const [refused, setRefused] = useState(false);
  // Signing in and refreshing never send the current account's token.
  const [authClient] = useState(() => createMobileApiClient());

  const [{ manager, takeSignInPrompt }] = useState(() => {
    let accountId: number | null = null;
    let signInPrompt = false;
    return {
      manager: createSessionManager({
        load: loadSession,
        save: saveSession,
        clear: clearSession,
        refresh: ({ email, refreshToken }) =>
          authClient.refreshAccessToken({ email, refreshToken }),
        isExpired: isAccessTokenExpired,
        onChange(next, expired) {
          const nextId = next?.id ?? null;
          // One account's data never stays for another, or for nobody.
          if (accountId !== null && accountId !== nextId) queryClient.clear();
          setLeftAccount(accountId !== null && nextId === null && !expired);
          accountId = nextId;
          signInPrompt = expired;
          // A new session or a refreshed one starts clean.
          setRefused(false);
          setSession(next);
          setStatus(next ? "authenticated" : "unauthenticated");
        }
      }),
      takeSignInPrompt() {
        const prompt = signInPrompt;
        signInPrompt = false;
        return prompt;
      }
    };
  });
  const [apiClient] = useState(() =>
    createMobileApiClient(manager.getAccessToken)
  );

  useEffect(() => {
    void manager.restore();
  }, [manager]);

  useEffect(
    () =>
      queryClient.getQueryCache().subscribe((event) => {
        if (
          event.type === "updated" &&
          event.action.type === "error" &&
          event.action.error instanceof MeadToolsApiError &&
          event.action.error.status === 401 &&
          manager.get()
        )
          setRefused(true);
      }),
    [manager, queryClient]
  );

  const signIn = useCallback(
    async (input: { email: string; password: string }) => {
      const response = await authClient.login(input);
      await manager.signIn(mobileSession(response, response));
    },
    [authClient, manager]
  );

  const register = useCallback(
    async (input: {
      email: string;
      password: string;
      public_username?: string;
    }) => {
      const response = await authClient.register(input);
      await manager.signIn(mobileSession(response, response));
    },
    [authClient, manager]
  );

  const signInWithGoogle = useCallback(
    async (idToken: string, options?: { createAccount?: boolean }) => {
      const response = await authClient.signInWithGoogle(idToken, options);
      await manager.signIn(mobileSession(response, response.user));
    },
    [authClient, manager]
  );

  const signInWithApple = useCallback(
    async (input: {
      identityToken: string;
      authorizationCode?: string;
      nonce: string;
      createAccount?: boolean;
    }) => {
      const response = await authClient.signInWithApple(input);
      await manager.signIn(mobileSession(response, response.user));
    },
    [authClient, manager]
  );

  return (
    <SessionContext
      value={{
        getAccessTokenForUser: manager.getAccessTokenForUser,
        session,
        status,
        leftAccount,
        sessionExpired: session !== null && refused,
        register,
        signIn,
        signInWithApple,
        signInWithGoogle,
        signOut: manager.signOut,
        takeSignInPrompt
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
  useRetryFailedQueries(queryClient);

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
