import jwt from "jsonwebtoken";

import { APPLE_ISSUER } from "./apple-token";

/**
 * Credentials for Apple's REST API (token exchange and revocation): the team
 * id, the Sign in with Apple key's id and its private key (.p8 contents).
 */
export type AppleClientConfig = {
  teamId: string;
  keyId: string;
  privateKey: string;
};

/** Reads the Apple REST credentials, or null when any is missing. */
export function appleClientConfigFromEnv(env: Record<string, string | undefined> = process.env): AppleClientConfig | null {
  const teamId = env.APPLE_TEAM_ID?.trim();
  const keyId = env.APPLE_SIGN_IN_KEY_ID?.trim();
  // Hosting dashboards often store multi-line keys with literal "\n".
  const privateKey = env.APPLE_SIGN_IN_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  if (!teamId || !keyId || !privateKey) return null;
  return { teamId, keyId, privateKey };
}

/** The short-lived ES256 client secret Apple's token and revoke endpoints expect. */
export function createAppleClientSecret(config: AppleClientConfig, clientId: string) {
  return jwt.sign({}, config.privateKey, {
    algorithm: "ES256",
    keyid: config.keyId,
    issuer: config.teamId,
    audience: APPLE_ISSUER,
    subject: clientId,
    expiresIn: "5m"
  });
}

/**
 * Trades the app's one-time authorization code for Apple tokens and returns
 * the refresh token, which MeadTools keeps so it can revoke the person's
 * Apple sign-in when they delete their account.
 */
export async function exchangeAppleAuthorizationCode(options: {
  code: string;
  clientId: string;
  config: AppleClientConfig;
  fetchImpl?: typeof fetch;
}): Promise<string> {
  const response = await (options.fetchImpl ?? fetch)(`${APPLE_ISSUER}/auth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: options.clientId,
      client_secret: createAppleClientSecret(options.config, options.clientId),
      code: options.code,
      grant_type: "authorization_code"
    })
  });
  const body = (await response.json().catch(() => null)) as { refresh_token?: unknown; error?: unknown } | null;
  if (!response.ok || typeof body?.refresh_token !== "string") {
    throw new Error(`Apple code exchange failed: ${response.status} ${String(body?.error ?? "")}`.trim());
  }
  return body.refresh_token;
}

/** Revokes a stored Apple refresh token (account deletion, #669). */
export async function revokeAppleRefreshToken(options: {
  refreshToken: string;
  clientId: string;
  config: AppleClientConfig;
  fetchImpl?: typeof fetch;
}): Promise<void> {
  const response = await (options.fetchImpl ?? fetch)(`${APPLE_ISSUER}/auth/revoke`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: options.clientId,
      client_secret: createAppleClientSecret(options.config, options.clientId),
      token: options.refreshToken,
      token_type_hint: "refresh_token"
    })
  });
  if (!response.ok) throw new Error(`Apple token revocation failed: ${response.status}`);
}
