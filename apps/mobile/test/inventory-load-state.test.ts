import assert from "node:assert/strict";
import test from "node:test";

import { MeadToolsApiError } from "@meadtools/api-client";

import { loadState } from "../src/inventory/load-state";

test("loaded inventory stays visible after a failed refresh unless access was refused", () => {
  const offline = new TypeError("Network request failed");
  assert.equal(loadState({ data: [], error: null }), "ok");
  assert.equal(loadState({ data: [], error: offline }), "stale");
  assert.equal(loadState({ data: undefined, error: offline }), "failed");
  assert.equal(
    loadState({ data: [], error: new MeadToolsApiError(500, { error: "x" }) }),
    "stale"
  );
  assert.equal(
    loadState({ data: [], error: new MeadToolsApiError(401, { error: "x" }) }),
    "failed"
  );
  assert.equal(
    loadState({ data: [], error: new MeadToolsApiError(403, { error: "x" }) }),
    "failed"
  );
});
