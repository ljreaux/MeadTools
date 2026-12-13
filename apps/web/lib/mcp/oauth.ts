import "server-only";
import { normalizeMcpScope, refreshMcpScope, selectMcpConsentScope } from "@meadtools/recipe-agent";
import { verifiedConsentPayload } from "./consent-signature";

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import prisma from "@/lib/prisma";
import { getPremiumAccessStatus } from "@/lib/db/premium-access";
import { isMcpRolloutEnabled } from "@/lib/mcp/access";
import { MCP_SCOPES, mcpOrigin, mcpResource } from "@/lib/mcp/metadata";
import { isAllowedMcpRedirect } from "@/lib/mcp/redirect-uri";
import { parseMcpClientRegistration } from "@/lib/mcp/client-registration";
import { isAllowedMcpOAuthState } from "@/lib/mcp/oauth-state";

const ACCESS_LIFETIME_MS = 60 * 60_000;
const REFRESH_LIFETIME_MS = 30 * 24 * 60 * 60_000;
const CODE_LIFETIME_MS = 10 * 60_000;
const CONSENT_LIFETIME_MS = 10 * 60_000;
const HASH_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export class OAuthRequestError extends Error {
  constructor(public code: string, message = code) { super(message); }
}

export function oauthHash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

/**
 * RFC 8707 lets an authorization server apply a default when a client omits
 * `resource`. MeadTools protects exactly one resource, so an omitted or empty
 * value means it; any other explicit value is still rejected by callers.
 * OpenAI's plugin portal omits `resource` on its OAuth requests.
 */
export function requestedMcpResource(value: string | null): string {
  return value ? value : mcpResource();
}

/**
 * A client that omits `scope` requests every advertised scope (as MCP clients
 * do from `scopes_supported`). Consent still defaults to basic access and only
 * the user's explicit choice grants account reads.
 */
export function requestedMcpScope(value: string | null): string | null {
  return normalizeMcpScope(value ?? MCP_SCOPES.join(" "));
}

function randomToken(prefix: string) {
  return `${prefix}${randomBytes(32).toString("base64url")}`;
}

function signingSecret() {
  const secret = process.env.MCP_OAUTH_SIGNING_SECRET;
  if (!secret || secret.length < 32) throw new Error("MCP OAuth signing is not configured.");
  return secret;
}

function hmac(value: string) {
  return createHmac("sha256", signingSecret()).update(value).digest("base64url");
}

export async function registerMcpOAuthClient(input: unknown) {
  if (!isMcpRolloutEnabled())
    throw new OAuthRequestError("temporarily_unavailable");
  const registration = parseMcpClientRegistration(input);
  if (!registration) throw new OAuthRequestError("invalid_client_metadata");
  const clientId = randomToken("mtmcp_client_");
  const client = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(439, 0)`;
    // Retain active grants and outstanding codes; only unused old clients expire.
    await tx.$executeRaw`DELETE FROM mcp_oauth_clients c
      WHERE c.created_at < CURRENT_TIMESTAMP - INTERVAL '30 days'
      AND NOT EXISTS (SELECT 1 FROM mcp_oauth_sessions s WHERE s.client_id = c.client_id AND s.revoked_at IS NULL AND s.refresh_expires_at > CURRENT_TIMESTAMP)
      AND NOT EXISTS (SELECT 1 FROM mcp_oauth_codes a WHERE a.client_id = c.client_id AND a.consumed_at IS NULL AND a.expires_at > CURRENT_TIMESTAMP)`;
    const now = new Date();
    const budget = await tx.mcp_registration_budget.findUnique({
      where: { id: true },
    });
    const reset =
      !budget || budget.window_start.getTime() <= now.getTime() - 60 * 60_000;
    if (
      (!reset && budget.call_count >= 60) ||
      (await tx.mcp_oauth_clients.count()) >= 1_000
    ) {
      throw new OAuthRequestError("registration_rate_limited");
    }
    await tx.mcp_registration_budget.upsert({
      where: { id: true },
      create: { id: true, window_start: now, call_count: 1 },
      update: reset
        ? { window_start: now, call_count: 1 }
        : { call_count: { increment: 1 } },
    });
    return tx.mcp_oauth_clients.create({
      data: {
        client_id: clientId,
        client_name: registration.name,
        redirect_uris: registration.uris,
      },
    });
  });
  return {
    client_id: client.client_id,
    client_name: client.client_name,
    redirect_uris: client.redirect_uris,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
    client_id_issued_at: Math.floor(client.created_at.getTime() / 1_000),
  };
}

export type AuthorizationRequest = {
  userId: number;
  clientId: string;
  clientName: string;
  redirectUri: string;
  codeChallenge: string;
  resource: string;
  scope: string;
  state: string;
};

export async function validateAuthorizationRequest(params: URLSearchParams, userId: number): Promise<AuthorizationRequest> {
  const clientId = params.get("client_id") ?? "";
  const redirectUri = params.get("redirect_uri") ?? "";
  const codeChallenge = params.get("code_challenge") ?? "";
  const resource = requestedMcpResource(params.get("resource"));
  const scope = requestedMcpScope(params.get("scope"));
  const state = params.get("state") ?? "";
  if (
    params.get("response_type") !== "code" ||
    params.get("code_challenge_method") !== "S256" ||
    !HASH_PATTERN.test(codeChallenge) ||
    resource !== mcpResource() || !scope ||
    !isAllowedMcpOAuthState(state)
  ) throw new OAuthRequestError("invalid_request");
  const client = await prisma.mcp_oauth_clients.findUnique({ where: { client_id: clientId } });
  if (!client || !client.redirect_uris.includes(redirectUri)) {
    throw new OAuthRequestError("invalid_client");
  }
  return { userId, clientId, clientName: client.client_name, redirectUri,
    codeChallenge, resource, scope, state };
}

export function signConsentRequest(request: AuthorizationRequest) {
  const payload = Buffer.from(JSON.stringify({
    ...request,
    expiresAt: Date.now() + CONSENT_LIFETIME_MS,
  })).toString("base64url");
  return `${payload}.${hmac(payload)}`;
}

export function verifyConsentRequest(value: string, userId: number): AuthorizationRequest {
  const payload = verifiedConsentPayload(value, signingSecret());
  if (!payload) throw new OAuthRequestError("invalid_request");
  let parsed: AuthorizationRequest & { expiresAt: number };
  try { parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); }
  catch { throw new OAuthRequestError("invalid_request"); }
  if (
    parsed.userId !== userId || parsed.expiresAt <= Date.now() ||
    parsed.resource !== mcpResource() || !normalizeMcpScope(parsed.scope) ||
    !HASH_PATTERN.test(parsed.codeChallenge) || !isAllowedMcpRedirect(parsed.redirectUri)
  ) throw new OAuthRequestError("invalid_request");
  return parsed;
}

export function oauthRedirect(request: AuthorizationRequest, value: { code?: string; error?: string }) {
  const url = new URL(request.redirectUri);
  if (value.code) url.searchParams.set("code", value.code);
  if (value.error) url.searchParams.set("error", value.error);
  url.searchParams.set("state", request.state);
  url.searchParams.set("iss", mcpOrigin());
  return url;
}

export async function issueAuthorizationCode(request: AuthorizationRequest, signedConsent: string, accountRead = false) {
  const scope = selectMcpConsentScope(request.scope, accountRead);
  if (!scope) throw new OAuthRequestError("invalid_scope");
  if (!isMcpRolloutEnabled()) throw new OAuthRequestError("temporarily_unavailable");
  const access = await getPremiumAccessStatus(request.userId);
  if (!access.premiumEnabled) throw new OAuthRequestError("access_denied");
  const code = randomToken("mtmcp_code_");
  try {
    await prisma.mcp_oauth_codes.create({ data: {
      code_hash: oauthHash(code), consent_hash: oauthHash(signedConsent),
      user_id: request.userId, client_id: request.clientId,
      redirect_uri: request.redirectUri, code_challenge: request.codeChallenge,
      resource: request.resource, scope,
      expires_at: new Date(Date.now() + CODE_LIFETIME_MS),
    } });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      throw new OAuthRequestError("invalid_request", "This authorization was already used.");
    }
    throw error;
  }
  return code;
}

export async function exchangeAuthorizationCode(input: {
  code: string; clientId: string; redirectUri: string; verifier: string; resource: string;
}) {
  if (!isMcpRolloutEnabled()) throw new OAuthRequestError("temporarily_unavailable");
  if (
    input.code.length > 100 || input.clientId.length > 128 ||
    input.redirectUri.length > 2048 || input.resource !== mcpResource() ||
    !/^[A-Za-z0-9._~-]{43,128}$/.test(input.verifier)
  ) throw new OAuthRequestError("invalid_grant");
  const now = new Date();
  const code = await prisma.mcp_oauth_codes.findUnique({ where: { code_hash: oauthHash(input.code) } });
  if (
    !code || code.consumed_at || code.expires_at <= now ||
    code.client_id !== input.clientId || code.redirect_uri !== input.redirectUri ||
    code.resource !== input.resource || !normalizeMcpScope(code.scope)
  ) throw new OAuthRequestError("invalid_grant");
  const challenge = createHash("sha256").update(input.verifier).digest("base64url");
  if (!timingSafeEqual(Buffer.from(challenge), Buffer.from(code.code_challenge))) {
    throw new OAuthRequestError("invalid_grant");
  }
  const access = await getPremiumAccessStatus(code.user_id, now);
  if (!access.premiumEnabled) throw new OAuthRequestError("access_denied");
  const client = await prisma.mcp_oauth_clients.findUnique({ where: { client_id: input.clientId } });
  if (!client || !client.redirect_uris.includes(input.redirectUri)) {
    throw new OAuthRequestError("invalid_client");
  }
  const accessToken = randomToken("mtmcp_");
  const refreshToken = randomToken("mtmcp_refresh_");
  const consumed = await prisma.$transaction(async (tx) => {
    const update = await tx.mcp_oauth_codes.updateMany({
      where: { code_hash: code.code_hash, consumed_at: null, expires_at: { gt: now } },
      data: { consumed_at: now },
    });
    if (update.count !== 1) return false;
    await tx.mcp_oauth_sessions.create({ data: {
      user_id: code.user_id, client_id: input.clientId, label: client.client_name,
      access_token_hash: oauthHash(accessToken), refresh_token_hash: oauthHash(refreshToken),
      resource: code.resource, scope: code.scope,
      access_expires_at: new Date(now.getTime() + ACCESS_LIFETIME_MS),
      refresh_expires_at: new Date(now.getTime() + REFRESH_LIFETIME_MS),
    } });
    return true;
  });
  if (!consumed) throw new OAuthRequestError("invalid_grant");
  return tokenResponse(accessToken, refreshToken, code.scope);
}

function tokenResponse(accessToken: string, refreshToken: string, scope: string) {
  return {
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: ACCESS_LIFETIME_MS / 1_000,
    refresh_token: refreshToken,
    scope,
  };
}

export async function exchangeRefreshToken(input: {
  refreshToken: string;
  clientId: string;
  resource: string;
  scope?: string;
}) {
  if (!isMcpRolloutEnabled())
    throw new OAuthRequestError("temporarily_unavailable");
  if (input.resource !== mcpResource() || input.refreshToken.length > 100) {
    throw new OAuthRequestError("invalid_grant");
  }
  const now = new Date();
  const digest = oauthHash(input.refreshToken);
  const result = await prisma.$transaction(async (tx) => {
    const active = await tx.mcp_oauth_sessions.findUnique({
      where: { refresh_token_hash: digest },
    });
    const consumed = active
      ? null
      : await tx.mcp_oauth_consumed_refresh_tokens.findUnique({
          where: { token_hash: digest },
        });
    const sessionId = active?.id ?? consumed?.session_id;
    if (!sessionId) return null;
    await tx.$queryRaw`SELECT id FROM mcp_oauth_sessions WHERE id = ${sessionId}::uuid FOR UPDATE`;
    const session = await tx.mcp_oauth_sessions.findUnique({
      where: { id: sessionId },
    });
    if (
      !session ||
      session.revoked_at ||
      session.refresh_expires_at <= now ||
      session.client_id !== input.clientId ||
      session.resource !== input.resource ||
      !refreshMcpScope(session.scope, input.scope)
    )
      return null;
    if (session.refresh_token_hash !== digest) {
      // Commit revocation before returning invalid_grant, including a concurrent loser.
      await tx.mcp_oauth_sessions.update({
        where: { id: session.id },
        data: { revoked_at: now },
      });
      return null;
    }
    const access = await getPremiumAccessStatus(session.user_id, now);
    if (!access.premiumEnabled) throw new OAuthRequestError("access_denied");
    const accessToken = randomToken("mtmcp_");
    const refreshToken = randomToken("mtmcp_refresh_");
    await tx.mcp_oauth_consumed_refresh_tokens.create({
      data: { token_hash: digest, session_id: session.id },
    });
    await tx.mcp_oauth_sessions.update({
      where: { id: session.id },
      data: {
        scope: refreshMcpScope(session.scope, input.scope)!,
        access_token_hash: oauthHash(accessToken),
        refresh_token_hash: oauthHash(refreshToken),
        access_expires_at: new Date(now.getTime() + ACCESS_LIFETIME_MS),
        refresh_expires_at: new Date(now.getTime() + REFRESH_LIFETIME_MS),
      },
    });
    return tokenResponse(accessToken, refreshToken, refreshMcpScope(session.scope, input.scope)!);
  });
  if (!result) throw new OAuthRequestError("invalid_grant");
  return result;
}

export async function revokeOAuthToken(clientId: string, token: string) {
  const digest = oauthHash(token);
  await prisma.mcp_oauth_sessions.updateMany({
    where: {
      client_id: clientId, revoked_at: null,
      OR: [{ access_token_hash: digest }, { refresh_token_hash: digest }],
    },
    data: { revoked_at: new Date() },
  });
}
