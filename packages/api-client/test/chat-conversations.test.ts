import assert from "node:assert/strict";
import test from "node:test";
import { createMeadToolsApiClient, MeadToolsApiError, MeadToolsContractError, type ApiRequestInit } from "../src/index";
const id = "a75a9c15-dc0f-4f73-ab39-1c5e9636cfa1";
const date = "2026-12-07T12:00:00.000Z";
const conversation = { id, title: "Test conversation", state: "active", messageCount: 0, contentBytes: 0,
  lastActivityAt: date, expiresAt: date, createdAt: date, updatedAt: date };

test("conversation methods preserve pagination, normalize input and use authenticated routes", async () => {
  const seen: [URL, ApiRequestInit][] = [];
  const api = createMeadToolsApiClient({ baseUrl: "https://meadtools.test", getAccessToken: () => "test-token",
    fetch: async (url, init) => {
      const parsed = new URL(url); seen.push([parsed, init]);
      const payload = init.method === "DELETE" ? { deleted: true } : parsed.pathname.endsWith(id) && init.method === "GET"
        ? { conversation, messages: [], nextBeforeSequence: 2, latestDraft: null }
        : init.method === "GET" ? { conversations: [conversation], nextCursor: "opaque+/=" } : { conversation };
      return { ok: true, status: 200, json: async () => payload };
    }
  });
  assert.equal((await api.listChatConversations({ state: "archived", query: "  fruit & honey  ", cursor: "opaque+/=", limit: 20 })).nextCursor, "opaque+/=");
  assert.equal(seen[0][0].searchParams.get("query"), "fruit & honey");
  assert.equal(seen[0][0].searchParams.get("state"), "archived");
  assert.equal(seen[0][0].searchParams.get("cursor"), "opaque+/=");
  await api.createChatConversation({ title: "  Test  " });
  assert.deepEqual(JSON.parse(seen[1][1].body!), { title: "Test" });
  assert.equal((await api.getChatThread(id, { beforeSequence: 7, limit: 30 })).nextBeforeSequence, 2);
  assert.equal(seen[2][0].searchParams.get("beforeSequence"), "7");
  await api.updateChatConversation(id, { title: " Renamed ", state: "archived" });
  assert.deepEqual(JSON.parse(seen[3][1].body!), { title: "Renamed", state: "archived" });
  assert.deepEqual(await api.deleteChatConversation(id), { deleted: true });
  assert.deepEqual(seen.map(([url, init]) => [url.pathname, init.method]), [
    ["/api/chat/conversations", "GET"], ["/api/chat/conversations", "POST"],
    [`/api/chat/conversations/${id}`, "GET"], [`/api/chat/conversations/${id}`, "PATCH"], [`/api/chat/conversations/${id}`, "DELETE"]
  ]);
  assert.ok(seen.every(([, init]) => init.headers?.authorization === "Bearer test-token"));
});

test("invalid chat IDs, pagination and changes fail before transport", async () => {
  let calls = 0;
  const api = createMeadToolsApiClient({ baseUrl: "https://meadtools.test", fetch: async () => { calls++; throw Error("Unexpected request"); } });
  for (const action of [
    () => api.getChatThread("../other"), () => api.deleteChatConversation("bad"),
    () => api.updateChatConversation(id, {}), () => api.updateChatConversation(id, { title: "  " }),
    () => api.createChatConversation({ title: "  " }), () => api.getChatThread(id, { beforeSequence: 0 }),
    () => api.listChatConversations({ query: " " }), () => api.listChatConversations({ limit: 101 })
  ]) await assert.rejects(action(), MeadToolsContractError);
  assert.equal(calls, 0);
});

test("all conversation methods validate replies and retain server errors without retrying writes", async () => {
  for (const status of [200, 401, 403, 404, 500]) {
    let calls = 0;
    const api = createMeadToolsApiClient({ baseUrl: "https://meadtools.test", fetch: async () => {
      calls++; return { ok: status === 200, status, json: async () => ({ error: "Unavailable" }) };
    } });
    for (const action of [() => api.listChatConversations(), () => api.createChatConversation(), () => api.getChatThread(id),
      () => api.updateChatConversation(id, { state: "active" }), () => api.deleteChatConversation(id)]) {
      await assert.rejects(action(), status === 200 ? MeadToolsContractError : MeadToolsApiError);
    }
    assert.equal(calls, 5);
  }
});
