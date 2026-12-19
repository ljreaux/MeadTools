import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";
import jwt from "jsonwebtoken";

import {
  APPLE_ISSUER,
  createAppleKeyLookup,
  getAllowedAppleAudiences,
  hashAppleNonce,
  verifyAppleIdentityToken
} from "@/lib/auth/apple-token";

const apple = generateKeyPairSync("rsa", { modulusLength: 2048 });
const stranger = generateKeyPairSync("rsa", { modulusLength: 2048 });
const rawNonce = "a-raw-nonce-from-the-app-0123456789";
const getKey = async (kid: string) => (kid === "apple-kid" ? apple.publicKey : null);

function sign(claims: Record<string, unknown> = {}, options: { key?: typeof apple.privateKey; kid?: string; expiresIn?: number } = {}) {
  return jwt.sign(
    {
      sub: "001234.apple-user",
      email: "brewer@example.com",
      email_verified: "true",
      nonce: hashAppleNonce(rawNonce),
      ...claims
    },
    options.key ?? apple.privateKey,
    {
      algorithm: "RS256",
      keyid: options.kid ?? "apple-kid",
      ...("iss" in claims ? {} : { issuer: APPLE_ISSUER }),
      ...("aud" in claims ? {} : { audience: "com.meadtools.mobile" }),
      expiresIn: options.expiresIn ?? 600
    }
  );
}

const verify = (token: string, nonce = rawNonce) =>
  verifyAppleIdentityToken({ token, rawNonce: nonce, audiences: ["com.meadtools.mobile"], getKey });

test("accepts a valid Apple token and returns its id and verified email", async () => {
  assert.deepEqual(await verify(sign({ is_private_email: "true" })), {
    sub: "001234.apple-user",
    email: "brewer@example.com",
    isPrivateEmail: true,
    audience: "com.meadtools.mobile"
  });
});

test("drops an email Apple has not verified", async () => {
  assert.equal((await verify(sign({ email_verified: false }))).email, null);
});

test("rejects a token signed by another key", async () => {
  await assert.rejects(verify(sign({}, { key: stranger.privateKey })), /invalid signature/);
});

test("rejects a token whose key id Apple doesn't publish", async () => {
  await assert.rejects(verify(sign({}, { kid: "other-kid" })), /key is unknown/);
});

test("rejects a token for another app", async () => {
  await assert.rejects(verify(sign({ aud: "com.example.other" })), /audience invalid/);
});

test("rejects a token from another issuer", async () => {
  await assert.rejects(verify(sign({ iss: "https://example.com" })), /issuer invalid/);
});

test("rejects an expired token", async () => {
  await assert.rejects(verify(sign({}, { expiresIn: -10 })), /jwt expired/);
});

test("rejects a token whose nonce doesn't match", async () => {
  await assert.rejects(verify(sign(), "a-different-nonce-0123456789"), /nonce does not match/);
  await assert.rejects(verify(sign({ nonce: rawNonce })), /nonce does not match/);
});

test("rejects an HS256 token made with the public key as secret", async () => {
  const forged = jwt.sign({ sub: "x", nonce: hashAppleNonce(rawNonce) }, "secret", {
    algorithm: "HS256",
    keyid: "apple-kid",
    issuer: APPLE_ISSUER,
    audience: "com.meadtools.mobile"
  });
  await assert.rejects(verify(forged));
});

test("reads allowed audiences from the environment", () => {
  assert.deepEqual(getAllowedAppleAudiences({}), ["com.meadtools.mobile"]);
  assert.deepEqual(getAllowedAppleAudiences({ APPLE_CLIENT_IDS: "a.b, c.d" }), ["a.b", "c.d"]);
});

test("caches Apple's keys and refetches once for an unknown key id", async () => {
  let fetches = 0;
  const jwk = { ...apple.publicKey.export({ format: "jwk" }), kid: "apple-kid", alg: "RS256", use: "sig" };
  const lookup = createAppleKeyLookup((async () => {
    fetches += 1;
    return new Response(JSON.stringify({ keys: [jwk] }));
  }) as typeof fetch);

  assert.ok(await lookup("apple-kid"));
  assert.ok(await lookup("apple-kid"));
  assert.equal(fetches, 1);
  assert.equal(await lookup("rotated-kid"), null);
  assert.equal(fetches, 2);
});
