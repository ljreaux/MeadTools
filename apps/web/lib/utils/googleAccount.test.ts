import assert from "node:assert/strict";
import test from "node:test";

import { findOrCreateGoogleUser } from "@/lib/auth/google-account";

type User = { id: number; email: string; role: string | null };

function store(initial: User[] = []) {
  const users = [...initial];
  const created: unknown[] = [];
  return {
    users,
    created,
    findByEmail: async (email: string) => users.find((user) => user.email === email) ?? null,
    create: async (data: { email: string }) => {
      created.push(data);
      const user = { id: users.length + 1, email: data.email, role: "user" };
      users.push(user);
      return user;
    }
  };
}

const profile = { email: "new@example.com", googleId: "google-123", picture: "https://example.com/p.png" };

test("signs in an existing account without creating one", async () => {
  const accounts = store([{ id: 7, email: "new@example.com", role: "user" }]);
  const result = await findOrCreateGoogleUser(profile, true, accounts);
  assert.deepEqual(result, { user: { id: 7, email: "new@example.com", role: "user" }, created: false });
  assert.equal(accounts.created.length, 0);
});

test("creates no account unless the person asked for one", async () => {
  const accounts = store();
  assert.equal(await findOrCreateGoogleUser(profile, false, accounts), null);
  assert.equal(accounts.created.length, 0);
});

test("creates a Google account with its id and a hidden picture", async () => {
  const accounts = store();
  const result = await findOrCreateGoogleUser(profile, true, accounts);
  assert.equal(result?.created, true);
  assert.equal(result?.user.email, "new@example.com");
  assert.deepEqual(accounts.created, [{
    email: "new@example.com",
    google_id: "google-123",
    google_avatar_url: "https://example.com/p.png",
    role: "user",
    show_google_avatar: false
  }]);
});

test("returns the account another request created first", async () => {
  const winner = { id: 9, email: "new@example.com", role: "user" };
  let lookups = 0;
  const result = await findOrCreateGoogleUser(profile, true, {
    findByEmail: async () => (lookups++ === 0 ? null : winner),
    create: async () => { throw new Error("Unique constraint failed on the fields: (`email`)"); }
  });
  assert.deepEqual(result, { user: winner, created: false });
});

test("rethrows a failed create when no account exists", async () => {
  await assert.rejects(findOrCreateGoogleUser(profile, true, {
    findByEmail: async () => null,
    create: async () => { throw new Error("database down"); }
  }), /database down/);
});
