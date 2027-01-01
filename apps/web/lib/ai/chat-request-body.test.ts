import assert from "node:assert/strict";
import test from "node:test";
import { withoutLegacyData } from "./chat-request-body";

test("a chat request carries its photo once", () => {
  const forwardedProps = { conversationId: "c", photo: { base64: "abc" } };
  const init = withoutLegacyData({
    method: "POST",
    body: JSON.stringify({
      messages: [],
      forwardedProps,
      data: { ...forwardedProps },
    }),
  });
  assert.equal(init?.method, "POST");
  assert.deepEqual(JSON.parse(String(init?.body)), {
    messages: [],
    forwardedProps,
  });
});

test("a request without a text body is left alone", () => {
  assert.equal(withoutLegacyData(undefined), undefined);
  const init = { method: "GET" };
  assert.equal(withoutLegacyData(init), init);
});
