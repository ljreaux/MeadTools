import assert from "node:assert/strict";
import test from "node:test";
import { ChatStreamError, readChatEventStream } from "../src/stream";
const expected = { threadId: "thread", runId: "run" };
const start = { type: "RUN_STARTED", ...expected };
const finish = { type: "RUN_FINISHED", ...expected };
const custom = (name: string, value: unknown) => ({
  type: "CUSTOM",
  name,
  value
});
const result = custom("recipe.turn", {
  result: { answer: "Final honey answer" }
});
async function collect(events: unknown[], bytewise = false) {
  const text = events
    .map((event) => `data: ${JSON.stringify(event)}\r\n\r\n`)
    .join("");
  async function* chunks() {
    const bytes = new TextEncoder().encode(text);
    if (bytewise) {
      for (const byte of bytes) yield new Uint8Array([byte]);
    } else yield bytes;
  }
  const seen = [];
  for await (const event of readChatEventStream(chunks(), expected))
    seen.push(event);
  return seen;
}

test("SSE handles byte-split UTF-8, CRLF, progress, preview reset, final answer and a correlated finish", async () => {
  assert.deepEqual(
    await collect(
      [
        start,
        custom("recipe.tool", {
          type: "tool_call",
          toolName: "search_wiki",
          detail: { count: 2 }
        }),
        custom("recipe.answer", { type: "answer_delta", delta: "Honig 🍯" }),
        custom("recipe.answer", { type: "answer_reset" }),
        custom("recipe.tool", {
          type: "tool_result",
          toolName: "search_wiki",
          status: "ok"
        }),
        result,
        finish
      ],
      true
    ),
    [
      { type: "tool_call", toolName: "search_wiki", detail: { count: 2 } },
      { type: "answer_delta", delta: "Honig 🍯" },
      { type: "answer_reset" },
      { type: "tool_result", toolName: "search_wiki", status: "ok" },
      { type: "result", answer: "Final honey answer", photoChecks: [] },
      { type: "complete" }
    ]
  );
});

test("stream failures, missing terminal events and cross-conversation events never become success", async () => {
  for (const events of [
    [],
    [start],
    [start, result],
    [start, finish],
    [start, { ...finish, threadId: "other" }],
    [
      start,
      { type: "RUN_ERROR", ...expected, message: "private upstream detail" }
    ],
    [
      start,
      custom("recipe.answer", { type: "reasoning_delta", delta: "private" })
    ],
    [
      start,
      custom("recipe.answer", {
        type: "answer_delta",
        delta: "x".repeat(65_537)
      })
    ]
  ]) {
    await assert.rejects(collect(events), ChatStreamError);
  }
});

test("unknown custom events and wire text do not leak tool payloads or duplicate the final answer", async () => {
  assert.deepEqual(
    await collect([
      start,
      custom("private.debug", { secret: "never display" }),
      { type: "TEXT_MESSAGE_CONTENT", delta: "duplicate" },
      result,
      finish
    ]),
    [
      { type: "result", answer: "Final honey answer", photoChecks: [] },
      { type: "complete" }
    ]
  );
});

test("malformed JSON and excessive unframed payloads fail closed", async () => {
  for (const text of ["data: {broken}\n\n", "data: " + "x".repeat(1_048_577)]) {
    async function* chunks() {
      yield new TextEncoder().encode(text);
    }
    await assert.rejects(async () => {
      for await (const _event of readChatEventStream(chunks(), expected)) {
        /* consume */
      }
    }, ChatStreamError);
  }
});
