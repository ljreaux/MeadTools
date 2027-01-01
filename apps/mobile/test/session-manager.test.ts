import assert from "node:assert/strict";
import test from "node:test";

import { ConnectionError } from "../src/api/errors";
import {
  createSessionManager,
  refreshFailure
} from "../src/auth/session-manager";
import type { MobileSession } from "../src/auth/session-storage";

const session = (id = 7, accessToken = "expired"): MobileSession => ({
  accessToken,
  email: `brewer${id}@example.com`,
  id,
  refreshToken: `refresh-${id}`,
  role: "user"
});
const offline = () => Promise.reject(new ConnectionError(new Error("offline")));
const rejected = () =>
  Promise.reject(
    Object.assign(new Error("refused"), {
      status: 500,
      body: { error: "Invalid refresh token" }
    })
  );

function setup(stored: MobileSession | null, refresh: () => Promise<{ accessToken: string; refreshToken?: string }>) {
  const state = {
    stored,
    refresh,
    refreshes: 0,
    changes: [] as [number | null, boolean][]
  };
  const manager = createSessionManager({
    load: async () => state.stored,
    save: async (next) => {
      state.stored = next;
    },
    clear: async () => {
      state.stored = null;
    },
    refresh: () => {
      state.refreshes += 1;
      return state.refresh();
    },
    isExpired: (token) => token === "expired",
    onChange: (next, expired) => state.changes.push([next?.id ?? null, expired])
  });
  return { manager, state };
}

test("no saved session starts signed out, and requests carry no token", async () => {
  const { manager, state } = setup(null, offline);
  await manager.restore();
  assert.deepEqual(state.changes, [[null, false]]);
  assert.equal(await manager.getAccessToken(), null);
});

test("an expired token without a connection keeps the account and refreshes later", async () => {
  const { manager, state } = setup(session(), offline);
  await manager.restore();
  assert.equal(manager.get()?.id, 7);
  assert.equal(state.stored?.id, 7);
  await assert.rejects(manager.getAccessToken(), ConnectionError);

  state.refresh = async () => ({ accessToken: "fresh" });
  assert.equal(await manager.getAccessToken(), "fresh");
  assert.equal(state.stored?.accessToken, "fresh");
});

test("a refused refresh signs the account out and asks it to sign in again", async () => {
  const { manager, state } = setup(session(), rejected);
  await manager.restore();
  assert.equal(manager.get(), null);
  assert.equal(state.stored, null);
  assert.deepEqual(state.changes.at(-1), [null, true]);
});

test("callers share one refresh", async () => {
  const { manager, state } = setup(session(), async () => ({ accessToken: "fresh" }));
  await manager.signIn(session());
  assert.deepEqual(
    await Promise.all([
      manager.getAccessToken(),
      manager.getAccessTokenForUser(7)
    ]),
    ["fresh", "fresh"]
  );
  assert.equal(state.refreshes, 1);
  assert.equal(await manager.getAccessTokenForUser(8), null);
});

test("signing out or in during a refresh never brings the old session back", async () => {
  let finish = (_tokens: { accessToken: string }) => {};
  const { manager, state } = setup(
    session(),
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  await manager.signIn(session());
  const first = manager.getAccessToken();
  await manager.signOut();
  finish({ accessToken: "fresh" });
  assert.equal(await first, null);
  assert.equal(state.stored, null);

  await manager.signIn(session());
  const second = manager.getAccessToken();
  await manager.signIn(session(8, "other"));
  finish({ accessToken: "fresh" });
  assert.equal(await second, null);
  assert.equal(await manager.getAccessToken(), "other");
  assert.equal(state.stored?.id, 8);
});

test("only the server's refusal ends a session", () => {
  assert.equal(refreshFailure({ status: 401 }), "rejected");
  assert.equal(
    refreshFailure({ status: 500, body: { error: "Invalid refresh token" } }),
    "rejected"
  );
  assert.equal(
    refreshFailure({ status: 500, body: { error: "Failed to refresh token" } }),
    "unavailable"
  );
  assert.equal(refreshFailure({ status: 503 }), "unavailable");
  assert.equal(
    refreshFailure(new ConnectionError(new Error("offline"))),
    "unavailable"
  );
});

test("a refresh keeps the newer refresh token, so an account in use stays signed in", async () => {
  const { manager, state } = setup(session(), async () => ({
    accessToken: "fresh",
    refreshToken: "renewed"
  }));
  await manager.restore();
  assert.equal(state.stored?.accessToken, "fresh");
  assert.equal(state.stored?.refreshToken, "renewed");
});

test("a server that sends no new refresh token leaves the old one in place", async () => {
  const { manager, state } = setup(session(), async () => ({
    accessToken: "fresh"
  }));
  await manager.restore();
  assert.equal(state.stored?.refreshToken, "refresh-7");
});
