import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";
import jwt from "jsonwebtoken";

import {
  appleClientConfigFromEnv,
  createAppleClientSecret,
  exchangeAppleAuthorizationCode,
  revokeAppleRefreshToken
} from "@/lib/auth/apple-client";

const key = generateKeyPairSync("ec", { namedCurve: "P-256" });
const config = {
  teamId: "TEAM123456",
  keyId: "KEY1234567",
  privateKey: key.privateKey.export({ format: "pem", type: "pkcs8" }).toString()
};

test("signs the client secret Apple expects", () => {
  const secret = createAppleClientSecret(config, "com.meadtools.mobile");
  const claims = jwt.verify(secret, key.publicKey, { algorithms: ["ES256"] }) as jwt.JwtPayload;
  assert.equal(jwt.decode(secret, { complete: true })?.header.kid, "KEY1234567");
  assert.equal(claims.iss, "TEAM123456");
  assert.equal(claims.sub, "com.meadtools.mobile");
  assert.equal(claims.aud, "https://appleid.apple.com");
  assert.ok((claims.exp ?? 0) - (claims.iat ?? 0) <= 300);
});

test("reads the config only when every value is set, with escaped newlines", () => {
  assert.equal(appleClientConfigFromEnv({ APPLE_TEAM_ID: "T" }), null);
  const read = appleClientConfigFromEnv({
    APPLE_TEAM_ID: "T",
    APPLE_SIGN_IN_KEY_ID: "K",
    APPLE_SIGN_IN_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----"
  });
  assert.equal(read?.privateKey, "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----");
});

test("exchanges the authorization code for a refresh token", async () => {
  let sent: { url: string; body: URLSearchParams } | undefined;
  const refreshToken = await exchangeAppleAuthorizationCode({
    code: "one-time-code",
    clientId: "com.meadtools.mobile",
    config,
    fetchImpl: (async (url: string, init: RequestInit) => {
      sent = { url, body: init.body as URLSearchParams };
      return new Response(JSON.stringify({ refresh_token: "apple-refresh", access_token: "a" }));
    }) as unknown as typeof fetch
  });
  assert.equal(refreshToken, "apple-refresh");
  assert.equal(sent?.url, "https://appleid.apple.com/auth/token");
  assert.equal(sent?.body.get("grant_type"), "authorization_code");
  assert.equal(sent?.body.get("code"), "one-time-code");
  assert.equal(sent?.body.get("client_id"), "com.meadtools.mobile");
});

test("throws when Apple refuses the code", async () => {
  await assert.rejects(
    exchangeAppleAuthorizationCode({
      code: "used",
      clientId: "com.meadtools.mobile",
      config,
      fetchImpl: (async () => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 })) as unknown as typeof fetch
    }),
    /invalid_grant/
  );
});

test("revokes a refresh token", async () => {
  let body: URLSearchParams | undefined;
  await revokeAppleRefreshToken({
    refreshToken: "apple-refresh",
    clientId: "com.meadtools.mobile",
    config,
    fetchImpl: (async (_url: string, init: RequestInit) => {
      body = init.body as URLSearchParams;
      return new Response(null, { status: 200 });
    }) as unknown as typeof fetch
  });
  assert.equal(body?.get("token"), "apple-refresh");
  assert.equal(body?.get("token_type_hint"), "refresh_token");
});
