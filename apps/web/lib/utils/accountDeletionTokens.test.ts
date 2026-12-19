import assert from "node:assert/strict";
import test from "node:test";

import {
  createDeletionToken,
  deletedAccountEmail,
  deletionLinkProblem,
  isProtectedAccount,
  passwordFingerprint,
  sha256Hex
} from "@/lib/account-deletion/tokens";
import { isUsableAccount } from "@/lib/auth/account-state";

const now = new Date("2026-12-19T20:00:00Z");
const user = { active: true, deleted_at: null, password: "$2b$10$hash" };
const request = {
  expires_at: new Date("2026-12-19T20:30:00Z"),
  used_at: null,
  password_fingerprint: passwordFingerprint("$2b$10$hash")
};

test("makes unguessable tokens and stores only their hash", () => {
  const first = createDeletionToken();
  const second = createDeletionToken();
  assert.notEqual(first.token, second.token);
  assert.ok(first.token.length >= 40);
  assert.equal(first.tokenHash, sha256Hex(first.token));
  assert.ok(!first.tokenHash.includes(first.token));
});

test("accepts a fresh, unused link for an active account", () => {
  assert.equal(deletionLinkProblem(request, user, now), null);
});

test("refuses a used, expired or unknown link", () => {
  assert.equal(deletionLinkProblem({ ...request, used_at: now }, user, now), "used");
  assert.equal(deletionLinkProblem({ ...request, expires_at: now }, user, now), "expired");
  assert.equal(deletionLinkProblem(null, user, now), "invalid");
});

test("refuses a link after the password changed or the account went away", () => {
  assert.equal(deletionLinkProblem(request, { ...user, password: "$2b$10$changed" }, now), "invalid");
  assert.equal(deletionLinkProblem(request, { ...user, deleted_at: now }, now), "invalid");
  assert.equal(deletionLinkProblem(request, { ...user, active: false }, now), "invalid");
});

test("works for accounts without a password (Google and Apple)", () => {
  const passwordless = { ...user, password: null };
  assert.equal(deletionLinkProblem({ ...request, password_fingerprint: passwordFingerprint(null) }, passwordless, now), null);
  assert.equal(deletionLinkProblem({ ...request, password_fingerprint: passwordFingerprint(null) }, user, now), "invalid");
});

test("protects admin accounts and account 1", () => {
  assert.equal(isProtectedAccount({ id: 1, role: "user" }), true);
  assert.equal(isProtectedAccount({ id: 9, role: "admin" }), true);
  assert.equal(isProtectedAccount({ id: 9, role: "user" }), false);
});

test("treats deleted and deactivated accounts as unusable for tokens", () => {
  assert.equal(isUsableAccount({ active: true, deleted_at: null }), true);
  assert.equal(isUsableAccount({ active: false, deleted_at: null }), false);
  assert.equal(isUsableAccount({ active: false, deleted_at: now }), false);
});

test("frees the real address with an undeliverable placeholder", () => {
  assert.equal(deletedAccountEmail(42), "deleted-42@deleted.invalid");
});
