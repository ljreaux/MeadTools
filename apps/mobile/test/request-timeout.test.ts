import assert from "node:assert/strict";
import test from "node:test";

import { requestTimeoutMs, withTimeout } from "../src/api/request-timeout";

test("a request that never answers is aborted and rejected", async () => {
  let signal: AbortSignal | undefined;
  await assert.rejects(
    withTimeout((given) => {
      signal = given;
      return new Promise(() => {});
    }, 10),
    /timed out/
  );
  assert.equal(signal?.aborted, true);
});

test("an answer or a failure in time passes through without aborting", async () => {
  let signal: AbortSignal | undefined;
  const answer = await withTimeout(async (given) => {
    signal = given;
    return "ok";
  }, 1_000);
  assert.equal(answer, "ok");
  assert.equal(signal?.aborted, false);
  await assert.rejects(
    withTimeout(() => Promise.reject(new Error("refused")), 1_000),
    /refused/
  );
});

test("large uploads get more time", () => {
  assert.equal(requestTimeoutMs(undefined), 30_000);
  assert.equal(requestTimeoutMs("{}") < 31_000, true);
  assert.equal(requestTimeoutMs("x".repeat(1_000_000)), 130_000);
});
