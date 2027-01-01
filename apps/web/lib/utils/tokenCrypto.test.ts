import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";

import { decryptToken, encryptToken, parseTokenEncryptionKey } from "@/lib/auth/token-crypto";

const key = randomBytes(32);

test("round-trips a token and never stores it in the clear", () => {
  const stored = encryptToken("apple-refresh-token", key);
  assert.ok(stored.startsWith("v1."));
  assert.ok(!stored.includes("apple-refresh-token"));
  assert.notEqual(stored, encryptToken("apple-refresh-token", key));
  assert.equal(decryptToken(stored, key), "apple-refresh-token");
});

test("rejects a changed value or the wrong key", () => {
  const stored = encryptToken("apple-refresh-token", key);
  const parts = stored.split(".");
  parts[3] = Buffer.from("tampered").toString("base64url");
  assert.throws(() => decryptToken(parts.join("."), key));
  assert.throws(() => decryptToken(stored, randomBytes(32)));
});

test("needs a 32-byte base64 key", () => {
  assert.equal(parseTokenEncryptionKey(undefined), null);
  assert.equal(parseTokenEncryptionKey(key.toString("base64"))?.length, 32);
  assert.throws(() => parseTokenEncryptionKey(randomBytes(16).toString("base64")), /32 bytes/);
});
