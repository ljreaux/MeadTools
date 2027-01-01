import assert from "node:assert/strict";
import test from "node:test";
import { MeadToolsApiError } from "@meadtools/api-client";
import type { ChatConversationThreadResponse } from "@meadtools/api-contract/contracts";
import { citationWebUrl, conversationMessages, privateChatUnavailable } from "../src/chat/conversation-data";
const message = (id: string, sequence: number, content: string) => ({ id, sequence, content, role: "assistant" as const,
  status: "complete" as const, clientMessageId: null, citations: [], createdAt: "2026-12-07T12:00:00Z", completedAt: null });

test("older transcript pages render chronologically without replacing a newer response", () => {
  const pages = [
    { messages: [message("b", 2, "Complete answer"), message("c", 3, "Newest")] },
    { messages: [message("a", 1, "Oldest"), message("b", 2, "Partial answer")] }
  ] as ChatConversationThreadResponse[];
  assert.deepEqual(conversationMessages(pages).map(({ content }) => content), ["Oldest", "Complete answer", "Newest"]);
  assert.deepEqual(conversationMessages([]), []);
});

test("stored citations only open HTTP and HTTPS destinations", () => {
  assert.equal(citationWebUrl("https://example.com/source"), "https://example.com/source");
  assert.equal(citationWebUrl("http://localhost/source"), "http://localhost/source");
  for (const value of ["javascript:alert(1)", "file:///etc/passwd", "meadtools://account", "not a URL"]) assert.equal(citationWebUrl(value), null);
});

test("revoked access or missing conversations hide cached private data; connection failures keep history", () => {
  for (const status of [401, 403, 404]) assert.equal(privateChatUnavailable(new MeadToolsApiError(status, {})), true);
  for (const error of [new MeadToolsApiError(500, {}), new Error("Offline"), null]) assert.equal(privateChatUnavailable(error), false);
});
