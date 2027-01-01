import assert from "node:assert/strict";
import test from "node:test";

import { localizedWebPageUrl, resolveApiBaseUrl, resolvePublicWebOrigin } from "../src/config/api";

test("uses the production API when no override is configured", () => {
  assert.equal(resolveApiBaseUrl(""), "https://meadtools.com");
});

test("normalizes a configured API base URL", () => {
  assert.equal(
    resolveApiBaseUrl(" https://preview.example.com/api/// "),
    "https://preview.example.com/api"
  );
});

test("maps localhost to the Android emulator host", () => {
  assert.equal(
    resolveApiBaseUrl("http://localhost:3000", "android"),
    "http://10.0.2.2:3000"
  );
  assert.equal(
    resolveApiBaseUrl("http://localhost:3000", "ios"),
    "http://localhost:3000"
  );
});

test("rejects non-HTTP API URLs", () => {
  assert.throws(
    () => resolveApiBaseUrl("file:///tmp/meadtools"),
    /must use HTTP or HTTPS/
  );
});

test("the public web origin keeps localhost and drops any API path", () => {
  assert.equal(resolvePublicWebOrigin("http://localhost:3000"), "http://localhost:3000");
  assert.equal(resolvePublicWebOrigin(" https://preview.example.com/api/ "), "https://preview.example.com");
  assert.equal(resolvePublicWebOrigin(""), "https://meadtools.com");
});

test("opens web pages in the app's language", () => {
  const base = "https://meadtools.com";
  assert.equal(localizedWebPageUrl("/reset", "en", base), "https://meadtools.com/reset");
  assert.equal(localizedWebPageUrl("/reset", "de", base), "https://meadtools.com/de/reset");
  assert.equal(localizedWebPageUrl("privacy-policy", "de-AT", base), "https://meadtools.com/de/privacy-policy");
  assert.equal(localizedWebPageUrl("/reset", "fr", base), "https://meadtools.com/reset");
  assert.equal(localizedWebPageUrl("/reset", undefined, base), "https://meadtools.com/reset");
});
