import assert from "node:assert/strict";
import test from "node:test";
import { createMeadToolsApiClient, MeadToolsApiError, MeadToolsContractError, type ApiRequestInit } from "../src/index";
const input = { conversationId: "a75a9c15-dc0f-4f73-ab39-1c5e9636cfa1", clientMessageId: "7dc4446a-d7f0-45a4-bc9b-2a0aa14b0563", message: "  Mead question  " };
const correlation = { threadId: input.conversationId, runId: input.clientMessageId };
async function consume(stream: AsyncIterable<unknown>) { const events = []; for await (const event of stream) events.push(event); return events; }

test("native stream transport sends one AG-UI request, keeps the supplied ID and closes its reader", async () => {
  let request: ApiRequestInit | undefined, cancelled = false, released = false, calls = 0;
  const events = [{ type: "RUN_STARTED", ...correlation }, { type: "CUSTOM", name: "recipe.turn", value: { result: { answer: "Saved answer" } } }, { type: "RUN_FINISHED", ...correlation }];
  const bytes = new TextEncoder().encode(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""));
  const controller = new AbortController();
  const api = createMeadToolsApiClient({ baseUrl: "https://meadtools.test", getAccessToken: () => "test-token", fetch: async (url, init) => {
    calls++; request = init; assert.equal(url, "https://meadtools.test/api/chat/recipe");
    let sent = false;
    return { ok: true, status: 200, json: async () => null, body: { getReader: () => ({
      read: async () => sent ? { done: true } : (sent = true, { done: false, value: bytes }),
      cancel: async () => { cancelled = true; }, releaseLock: () => { released = true; }
    }) } };
  } });
  assert.deepEqual(await consume(api.streamChatMessage(input, { signal: controller.signal })), [{ type: "result", answer: "Saved answer" }, { type: "complete" }]);
  const body = JSON.parse(request!.body!);
  assert.deepEqual(body.messages, [{ id: input.clientMessageId, role: "user", content: "Mead question" }]);
  assert.deepEqual(body.forwardedProps, { conversationId: input.conversationId, clientMessageId: input.clientMessageId });
  assert.equal(request!.signal, controller.signal);
  assert.equal(request!.headers.authorization, "Bearer test-token");
  assert.equal(request!.headers.accept, "text/event-stream");
  assert.equal(calls, 1); assert.ok(cancelled && released);
});

test("invalid messages fail before transport and HTTP credit/conflict failures are not retried", async () => {
  let calls = 0;
  const api = createMeadToolsApiClient({ baseUrl: "https://meadtools.test", fetch: async () => { calls++; return { ok: false, status: 402, json: async () => ({ error: "Insufficient credits", availableCredits: 0, requiredCredits: 67 }) }; } });
  for (const message of [" ", "x".repeat(4_001)]) await assert.rejects(consume(api.streamChatMessage({ ...input, message })), MeadToolsContractError);
  assert.equal(calls, 0);
  await assert.rejects(consume(api.streamChatMessage(input)), (error: unknown) => error instanceof MeadToolsApiError && error.status === 402);
  assert.equal(calls, 1);
});

test("abort releases the reader and cannot report a completed turn", async () => {
  const controller = new AbortController(); let cancelled = false;
  const api = createMeadToolsApiClient({ baseUrl: "https://meadtools.test", fetch: async () => ({ ok: true, status: 200, json: async () => null,
    body: { getReader: () => ({ read: async () => { controller.abort(); return { done: false, value: new TextEncoder().encode(`data: ${JSON.stringify({ type: "RUN_STARTED", ...correlation })}\n\n`) }; }, cancel: async () => { cancelled = true; }, releaseLock: () => {} }) }
  }) });
  await assert.rejects(consume(api.streamChatMessage(input, { signal: controller.signal })));
  assert.equal(cancelled, true);
});
