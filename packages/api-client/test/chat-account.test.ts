import assert from "node:assert/strict";
import test from "node:test";
import { createMeadToolsApiClient, MeadToolsApiError, MeadToolsContractError, type ApiRequestInit } from "../src/index";

const access = { chatEnabled: false, mode: "beta_allowlist", granted: false, paymentRestricted: true };
const activity = {
  availableCredits: -42, purchasesEnabled: true,
  activities: [{ operationId: "abcdef01-2345-6789-abcd-ef0123456789", occurredAt: "2026-12-07T12:00:00.000Z",
    creditsDelta: -12, kind: "usage", entryTypes: ["usage"], paymentAmountCents: null, paymentCurrency: null }],
  nextCursor: "opaque+/="
};

test("chat account reads use bearer auth and preserve restriction, negative balance and history cursor", async () => {
  const seen: [string, ApiRequestInit][] = [];
  const api = createMeadToolsApiClient({ baseUrl: "https://meadtools.test", getAccessToken: () => "test-access",
    fetch: async (url, init) => { seen.push([url, init]); return { ok: true, status: 200, json: async () => url.includes("/chat/access") ? access : activity }; }
  });
  assert.deepEqual(await api.getChatAccess(), { ...access, photosEnabled: false });
  assert.deepEqual(await api.getCreditActivity({ cursor: "opaque+/=", limit: 20 }), activity);
  assert.equal(new URL(seen[1][0]).searchParams.get("cursor"), "opaque+/=");
  assert.equal(new URL(seen[1][0]).searchParams.get("limit"), "20");
  assert.ok(seen.every(([, init]) => init.method === "GET" && init.headers?.authorization === "Bearer test-access"));
  await assert.rejects(api.getCreditActivity({ limit: 51 }), MeadToolsContractError);
  await assert.rejects(api.getCreditActivity({ cursor: "" }), MeadToolsContractError);
  assert.equal(seen.length, 2);
});

test("chat account methods reject malformed replies and propagate authentication errors", async () => {
  const bad = createMeadToolsApiClient({ baseUrl: "https://meadtools.test", fetch: async () => ({ ok: true, status: 200, json: async () => ({}) }) });
  await assert.rejects(bad.getChatAccess(), MeadToolsContractError);
  await assert.rejects(bad.getCreditActivity(), MeadToolsContractError);
  const denied = createMeadToolsApiClient({ baseUrl: "https://meadtools.test", fetch: async () => ({ ok: false, status: 401, json: async () => ({ error: "Unauthorized" }) }) });
  await assert.rejects(denied.getChatAccess(), MeadToolsApiError);
  await assert.rejects(denied.getCreditActivity(), MeadToolsApiError);
});
