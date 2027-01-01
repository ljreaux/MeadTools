import type { MobileSession } from "./session-storage";

/** Whether a failed refresh means the account has to sign in again. */
export type RefreshFailure = "rejected" | "unavailable";

/**
 * The refresh route answers 400 or 401 for a request it refuses, but 500 with
 * this message for an expired or invalid refresh token. Every other failure
 * (no connection, a server error) can pass, so the session is kept.
 */
export function refreshFailure(error: unknown): RefreshFailure {
  const { status, body } = (error ?? {}) as {
    status?: unknown;
    body?: unknown;
  };
  if (status === 400 || status === 401 || status === 403) return "rejected";
  const message = (body as { error?: unknown } | null | undefined)?.error;
  return status === 500 && message === "Invalid refresh token"
    ? "rejected"
    : "unavailable";
}

export type SessionManagerOptions = {
  load(): Promise<MobileSession | null>;
  save(session: MobileSession): Promise<void>;
  clear(): Promise<void>;
  /** Exchanges the refresh token for new tokens; older servers send no refresh token. */
  refresh(
    session: MobileSession
  ): Promise<{ accessToken: string; refreshToken?: string }>;
  isExpired(accessToken: string): boolean;
  /**
   * Runs whenever the session changes, with null once signed out. `expired`
   * means the account has to sign in again, rather than chose to leave.
   */
  onChange(session: MobileSession | null, expired: boolean): void;
};

/**
 * The signed-in session outside React, so callbacks always read the latest
 * one. An account stays signed in while its access token can't be refreshed
 * for lack of a connection, so its brews and unsent entries stay available
 * offline.
 */
export function createSessionManager(options: SessionManagerOptions) {
  let current: MobileSession | null = null;
  let refreshing: {
    session: MobileSession;
    result: Promise<string | null>;
  } | null = null;

  const change = (next: MobileSession | null, expired = false) => {
    current = next;
    options.onChange(next, expired);
  };

  /** A new access token, or null once the server refuses the session. */
  const refresh = (session: MobileSession) => {
    // Concurrent callers share one refresh.
    if (refreshing?.session === session) return refreshing.result;
    const result = (async () => {
      try {
        const { accessToken, refreshToken } = await options.refresh(session);
        // Never apply a refresh to a session that was replaced meanwhile.
        if (current !== session) return null;
        const next = {
          ...session,
          accessToken,
          refreshToken: refreshToken ?? session.refreshToken
        };
        await options.save(next);
        if (current !== session) {
          // Signed out or replaced while saving: put the current state back.
          await (current ? options.save(current) : options.clear());
          return null;
        }
        change(next);
        return accessToken;
      } catch (error) {
        if (refreshFailure(error) === "rejected") return null;
        throw error;
      } finally {
        if (refreshing?.session === session) refreshing = null;
      }
    })();
    refreshing = { session, result };
    return result;
  };

  const getAccessTokenForUser = async (
    userId: number,
    { forceRefresh = false }: { forceRefresh?: boolean } = {}
  ) => {
    const session = current;
    if (!session || session.id !== userId) return null;
    if (!forceRefresh && !options.isExpired(session.accessToken))
      return session.accessToken;
    const accessToken = await refresh(session);
    return current?.id === userId ? accessToken : null;
  };

  const signOut = async ({ expired = false }: { expired?: boolean } = {}) => {
    change(null, expired);
    await options.clear();
  };

  return {
    get: () => current,

    /** Reads the saved session; the account is signed in before any request. */
    async restore() {
      const stored = await options.load().catch(() => null);
      change(stored);
      if (!stored || !options.isExpired(stored.accessToken)) return;
      try {
        if ((await refresh(stored)) === null && current === stored)
          await signOut({ expired: true });
      } catch {
        // No answer from the server: stay signed in and refresh on next use.
      }
    },

    async signIn(session: MobileSession) {
      await options.save(session);
      change(session);
    },

    signOut,
    getAccessTokenForUser,

    /** The token for ordinary requests; null sends them without an account. */
    getAccessToken: async () =>
      current ? getAccessTokenForUser(current.id) : null
  };
}

export type SessionManager = ReturnType<typeof createSessionManager>;
