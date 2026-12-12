import assert from "node:assert/strict";
import test from "node:test";
import { getOpenAiAppsChallenge } from "./openai-apps-challenge";

test("serves the configured token as plain text", async () => {
  const response = getOpenAiAppsChallenge("  abc123-TOKEN_value.x  ");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(await response.text(), "abc123-TOKEN_value.x");
});

test("is not found when no token is configured", () => {
  assert.equal(getOpenAiAppsChallenge(undefined).status, 404);
  assert.equal(getOpenAiAppsChallenge("   ").status, 404);
});

test("refuses values that are not a plain opaque token", () => {
  assert.equal(getOpenAiAppsChallenge("<script>alert(1)</script>").status, 404);
  assert.equal(getOpenAiAppsChallenge("line1\nline2").status, 404);
  assert.equal(getOpenAiAppsChallenge("x".repeat(513)).status, 404);
});
