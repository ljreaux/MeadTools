import test from "node:test";
import assert from "node:assert/strict";
import {
  chatConversationListQuerySchema,
  chatPhotoAccessQuerySchema,
  chatPhotoAccessResponseSchema,
  chatPhotoPathParamsSchema,
  chatPhotoUploadSchema,
  createChatConversationRequestBodySchema,
  updateChatConversationRequestBodySchema,
} from "../src/zod/chat";

test("chat conversation creation accepts an optional compact title", () => {
  assert.deepEqual(
    createChatConversationRequestBodySchema.parse({
      title: " Blackberry batch ",
    }),
    { title: "Blackberry batch" },
  );
});

test("chat conversation updates require an actual supported change", () => {
  assert.equal(
    updateChatConversationRequestBodySchema.safeParse({}).success,
    false,
  );
  assert.deepEqual(
    updateChatConversationRequestBodySchema.parse({ state: "archived" }),
    { state: "archived" },
  );
});

test("chat conversation list search accepts compact title queries", () => {
  assert.deepEqual(
    chatConversationListQuerySchema.parse({
      query: "  blackberry bochet  ",
      limit: "20",
    }),
    { query: "blackberry bochet", limit: 20 },
  );
  assert.equal(
    chatConversationListQuerySchema.safeParse({ query: "" }).success,
    false,
  );
  assert.deepEqual(
    chatConversationListQuerySchema.parse({ cursor: "opaque-page-cursor" }),
    { cursor: "opaque-page-cursor" },
  );
});

test("chat photo access takes a photo ID and a known size", () => {
  assert.deepEqual(chatPhotoAccessQuerySchema.parse({}), { variant: "image" });
  assert.equal(chatPhotoAccessQuerySchema.safeParse({ variant: "original" }).success, false);
  assert.equal(chatPhotoPathParamsSchema.safeParse({ photoId: "../brews/1" }).success, false);
  assert.ok(
    chatPhotoAccessResponseSchema.safeParse({
      url: "https://example.com/photo.webp",
      expires_at: "2026-12-22T00:00:00.000Z",
    }).success,
  );
});

test("a chat photo upload is one bounded image", () => {
  const upload = { content_type: "image/jpeg", base64: "AAAA" };
  assert.ok(chatPhotoUploadSchema.safeParse(upload).success);
  for (const change of [
    { content_type: "image/gif" },
    { base64: "https://example.com/a.jpg" },
    { base64: "A".repeat(4_194_308) },
    { url: "https://example.com/a.jpg" },
  ]) {
    assert.equal(chatPhotoUploadSchema.safeParse({ ...upload, ...change }).success, false);
  }
});
