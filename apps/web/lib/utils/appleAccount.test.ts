import assert from "node:assert/strict";
import test from "node:test";

import { findOrCreateAppleUser } from "@/lib/auth/apple-account";

type User = { id: number; email: string; role: string | null };

function store(initial: User[] = [], links: Record<number, string> = {}) {
  const users = [...initial];
  const appleLinks = new Map(Object.entries(links).map(([id, sub]) => [Number(id), sub]));
  return {
    users,
    appleLinks,
    findByAppleSub: async (sub: string) => {
      const id = [...appleLinks].find(([, linked]) => linked === sub)?.[0];
      return users.find((user) => user.id === id) ?? null;
    },
    findByEmail: async (email: string) => users.find((user) => user.email === email) ?? null,
    findAppleSubForUser: async (id: number) => appleLinks.get(id) ?? null,
    createWithApple: async (data: { email: string }, sub: string) => {
      const user = { id: users.length + 1, email: data.email, role: "user" };
      users.push(user);
      appleLinks.set(user.id, sub);
      return user;
    },
    link: async (id: number, sub: string) => {
      appleLinks.set(id, sub);
    }
  };
}

const profile = { sub: "apple-1", email: "brewer@example.com", isPrivateEmail: false, audience: "com.meadtools.mobile" };
const brewer = { id: 7, email: "brewer@example.com", role: "user" };

test("signs in the account linked to the Apple id, even under another email", async () => {
  const accounts = store([{ ...brewer, email: "changed@example.com" }], { 7: "apple-1" });
  const result = await findOrCreateAppleUser(profile, false, accounts);
  assert.deepEqual(result, { kind: "signed-in", user: { ...brewer, email: "changed@example.com" }, created: false });
});

test("links an existing account with the same verified email", async () => {
  const accounts = store([brewer]);
  assert.deepEqual(await findOrCreateAppleUser(profile, false, accounts), { kind: "signed-in", user: brewer, created: false });
  assert.equal(accounts.appleLinks.get(7), "apple-1");
});

test("won't relink an account that uses another Apple ID", async () => {
  const accounts = store([brewer], { 7: "apple-2" });
  assert.deepEqual(await findOrCreateAppleUser(profile, true, accounts), { kind: "linked-elsewhere" });
  assert.equal(accounts.appleLinks.get(7), "apple-2");
});

test("reports a missing account without creating one", async () => {
  const accounts = store();
  assert.deepEqual(await findOrCreateAppleUser(profile, false, accounts), { kind: "not-found", email: "brewer@example.com" });
  assert.equal(accounts.users.length, 0);
});

test("creates the account with its Apple link when asked, private relay included", async () => {
  const accounts = store();
  const relay = { ...profile, email: "abc123@privaterelay.appleid.com", isPrivateEmail: true };
  const result = await findOrCreateAppleUser(relay, true, accounts);
  assert.equal(result.kind, "signed-in");
  assert.equal(result.kind === "signed-in" && result.created, true);
  assert.deepEqual(accounts.users[0], { id: 1, email: "abc123@privaterelay.appleid.com", role: "user" });
  assert.equal(accounts.appleLinks.get(1), "apple-1");
});

test("needs an email to match or create when the Apple id is new", async () => {
  assert.deepEqual(await findOrCreateAppleUser({ ...profile, email: null }, true, store()), { kind: "no-email" });
});

test("uses the account a concurrent request created", async () => {
  const accounts = store();
  accounts.createWithApple = async () => {
    accounts.users.push({ id: 9, email: "brewer@example.com", role: "user" });
    accounts.appleLinks.set(9, "apple-1");
    throw new Error("unique constraint");
  };
  const result = await findOrCreateAppleUser(profile, true, accounts);
  assert.deepEqual(result, { kind: "signed-in", user: { id: 9, email: "brewer@example.com", role: "user" }, created: false });
});
