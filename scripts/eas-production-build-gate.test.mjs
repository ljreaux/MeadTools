import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { releaseHasBuildLabel } from "./eas-production-build-gate.mjs";

const sha = "a".repeat(40);

function releasePR(overrides = {}) {
  return {
    labels: [{ name: "release-ready" }, { name: "build-mobile-production" }],
    base: { ref: "main" },
    merged_at: "2027-01-04T15:20:00Z",
    merge_commit_sha: sha,
    ...overrides
  };
}

// Returns each reply in turn, then repeats the last one.
function check(...replies) {
  const calls = { reads: 0, waits: 0 };
  const result = releaseHasBuildLabel(sha, {
    readPulls: async () => {
      const reply = replies[Math.min(calls.reads, replies.length - 1)];
      calls.reads += 1;
      if (reply instanceof Error) throw reply;
      return reply;
    },
    wait: async () => {
      calls.waits += 1;
    },
    log: () => {}
  });
  return { result, calls };
}

test("a release builds only when its PR has the label", async () => {
  assert.equal(await check([releasePR()]).result, true);
  const skipped = check([releasePR({ labels: [{ name: "release-ready" }] })]);
  assert.equal(await skipped.result, false);
  assert.equal(skipped.calls.waits, 0);
});

test("only the PR merged as this main commit counts", async () => {
  for (const other of [
    { base: { ref: "preview" } },
    { merged_at: null },
    { merge_commit_sha: "b".repeat(40) }
  ]) {
    assert.equal(await check([releasePR(other)]).result, false);
  }
});

test("a late PR link and a temporary GitHub error are retried", async () => {
  const { result, calls } = check(new Error("GitHub returned 403"), [], [releasePR()]);
  assert.equal(await result, true);
  assert.equal(calls.waits, 2);
});

test("a lasting GitHub error fails the run instead of skipping it", async () => {
  await assert.rejects(check(new Error("GitHub returned 403")).result, /403/);
});

test("starting the workflow by hand needs no label", () => {
  const script = fileURLToPath(new URL("./eas-production-build-gate.mjs", import.meta.url));
  const run = spawnSync(process.execPath, [script], {
    encoding: "utf8",
    env: { ...process.env, EAS_EVENT_NAME: "workflow_dispatch" }
  });
  assert.equal(run.stdout, "true\n");
});

test("the production workflow runs on main and every job waits for the gate", () => {
  const workflow = readFileSync(
    new URL("../apps/mobile/.eas/workflows/create-production-builds.yml", import.meta.url),
    "utf8"
  );
  assert.match(workflow, /push:\n {4}branches:\n {6}- main\n/);
  assert.match(workflow, /node \.\.\/\.\.\/scripts\/eas-production-build-gate\.mjs/);
  assert.match(
    workflow,
    /needs: \[release_gate\]\n {4}if: \$\{\{ needs\.release_gate\.outputs\.approved == 'true' \}\}/
  );
  const jobs = workflow.split(/^jobs:\n/m)[1].split(/^(?= {2}\w+:\n)/m);
  for (const job of jobs.filter((text) => !text.startsWith("  release_gate:"))) {
    assert.match(job, /^ {4}needs: \[\w+\]$/m);
  }
});
