import { createHash, createPublicKey, type JsonWebKey, type KeyObject } from "node:crypto";
import jwt from "jsonwebtoken";

export const APPLE_ISSUER = "https://appleid.apple.com";
const APPLE_KEYS_URL = "https://appleid.apple.com/auth/keys";

/** What MeadTools uses from a verified Apple identity token. */
export type AppleTokenProfile = {
  /** Apple's stable id for this person within the developer team. */
  sub: string;
  /** A verified address, or null when Apple did not include one. */
  email: string | null;
  /** True for Apple's private relay addresses. */
  isPrivateEmail: boolean;
  /** The bundle id or Services id the token was issued for. */
  audience: string;
};

export type AppleKeyLookup = (kid: string) => Promise<KeyObject | null>;

type AppleJwk = JsonWebKey & { kid?: string };

/** The bundle ids and Services ids whose tokens this server accepts. */
export function getAllowedAppleAudiences(env: Record<string, string | undefined> = process.env) {
  const configured = (env.APPLE_CLIENT_IDS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return configured.length > 0 ? configured : ["com.meadtools.mobile"];
}

/** SHA-256 of the app's raw nonce, as the app passes it to Apple. */
export function hashAppleNonce(rawNonce: string) {
  return createHash("sha256").update(rawNonce).digest("hex");
}

/**
 * Apple's signing keys, fetched from Apple and kept for an hour. A key id
 * that isn't cached triggers one refetch, since Apple rotates keys.
 */
export function createAppleKeyLookup(fetchImpl: typeof fetch = fetch): AppleKeyLookup {
  let cached: { keys: Map<string, KeyObject>; fetchedAt: number } | null = null;

  async function load() {
    const response = await fetchImpl(APPLE_KEYS_URL);
    if (!response.ok) throw new Error(`Apple keys request failed: ${response.status}`);
    const body = (await response.json()) as { keys?: AppleJwk[] };
    const keys = new Map<string, KeyObject>();
    for (const jwk of body.keys ?? []) {
      if (jwk.kid) keys.set(jwk.kid, createPublicKey({ key: jwk, format: "jwk" }));
    }
    cached = { keys, fetchedAt: Date.now() };
    return keys;
  }

  return async (kid) => {
    const fresh = cached && Date.now() - cached.fetchedAt < 60 * 60 * 1000;
    const keys = fresh && cached ? cached.keys : await load();
    if (keys.has(kid)) return keys.get(kid) ?? null;
    if (fresh) return (await load()).get(kid) ?? null;
    return null;
  };
}

/**
 * Verifies an Apple identity token: Apple's signature (RS256), issuer,
 * audience, expiry, and that its nonce is the SHA-256 of the raw nonce the
 * app generated for this sign-in. Throws when any check fails.
 */
export async function verifyAppleIdentityToken(options: {
  token: string;
  rawNonce: string;
  audiences: string[];
  getKey: AppleKeyLookup;
}): Promise<AppleTokenProfile> {
  const decoded = jwt.decode(options.token, { complete: true });
  const kid = decoded && typeof decoded === "object" ? decoded.header.kid : undefined;
  if (!kid) throw new Error("Apple token has no key id");
  const key = await options.getKey(kid);
  if (!key) throw new Error("Apple token key is unknown");

  const claims = jwt.verify(options.token, key, {
    algorithms: ["RS256"],
    issuer: APPLE_ISSUER,
    audience: options.audiences as [string, ...string[]]
  }) as jwt.JwtPayload & {
    nonce?: string;
    email?: string;
    email_verified?: boolean | string;
    is_private_email?: boolean | string;
  };

  if (!options.rawNonce || claims.nonce !== hashAppleNonce(options.rawNonce)) {
    throw new Error("Apple token nonce does not match");
  }
  if (!claims.sub) throw new Error("Apple token has no subject");

  const verified = claims.email_verified === true || claims.email_verified === "true";
  return {
    sub: claims.sub,
    email: claims.email && verified ? claims.email : null,
    isPrivateEmail: claims.is_private_email === true || claims.is_private_email === "true",
    audience: Array.isArray(claims.aud) ? claims.aud[0] : String(claims.aud)
  };
}
