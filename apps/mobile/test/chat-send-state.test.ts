import assert from "node:assert/strict";
import test from "node:test";
import { MeadToolsApiError } from "@meadtools/api-client";
import type { ChatMessageResponse } from "@meadtools/api-contract/contracts";
import {
  chatPhotoRefusal,
  chatSendErrorKey,
  submissionDelivery
} from "../src/chat/send-state";

test("delivery follows the submitted client ID, never another turn or an assistant preview", () => {
  const messages = [
    { clientMessageId: "current", role: "assistant", status: "complete" },
    { clientMessageId: "other", role: "user", status: "complete" }
  ] as ChatMessageResponse[];
  assert.equal(submissionDelivery("current", messages), "unknown");
  for (const status of [
    "pending",
    "complete",
    "failed",
    "cancelled"
  ] as const) {
    assert.equal(
      submissionDelivery("current", [
        ...messages,
        {
          clientMessageId: "current",
          role: "user",
          status
        } as ChatMessageResponse
      ]),
      status
    );
  }
});

test("credit, access, conflict and unknown-outcome errors use distinct safe messages", () => {
  for (const [status, key] of [
    [401, "sendSession"],
    [402, "sendCredits"],
    [403, "sendAccess"],
    [409, "sendConflict"],
    [429, "sendRateLimit"]
  ] as const) {
    assert.equal(
      chatSendErrorKey(
        new MeadToolsApiError(status, { error: "private detail" })
      ),
      `mobileChat.${key}`
    );
  }
  assert.equal(
    chatSendErrorKey(new Error("connection lost")),
    "mobileChat.sendUnknown"
  );
});

test("a refused photo names its own reason instead of the general one", () => {
  const refused = new MeadToolsApiError(409, {
    error: "Full",
    code: "STORAGE_FULL"
  });
  assert.equal(chatPhotoRefusal(refused), "STORAGE_FULL");
  assert.equal(
    chatSendErrorKey(refused),
    "chatbotTest.photo.errors.STORAGE_FULL"
  );
  assert.equal(
    chatPhotoRefusal(new MeadToolsApiError(409, { error: "Busy" })),
    undefined
  );
  assert.equal(chatPhotoRefusal(new Error("offline")), undefined);
  const tooLarge = new MeadToolsApiError(413, {
    error: "Chat request is too large."
  });
  assert.equal(
    chatSendErrorKey(tooLarge, true),
    "chatbotTest.photo.errors.PHOTO_TOO_LARGE"
  );
  assert.equal(chatSendErrorKey(tooLarge), "mobileChat.sendInvalid");
});
