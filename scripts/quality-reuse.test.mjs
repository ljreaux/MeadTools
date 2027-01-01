import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { findReusableRun, mergedHead, passedEveryJob, requiredJobs } from "./quality-reuse.mjs";

const merge = { before: "base", parents: ["base", "head"], baseInHead: true, tree: "t", headTree: "t" };
const all = { web: true, mobile: true, "bjcp-helper": true };
const job = (name, conclusion = "success") => ({ name, conclusion });
const everyJob = Object.values(requiredJobs).flat().map((name) => job(name));

test("only a single merge that adds nothing to an up-to-date PR can reuse its run", () => {
  assert.equal(mergedHead(merge), "head");
  // A direct push, such as a Weblate translation or a squash merge.
  assert.equal(mergedHead({ before: "base", parents: ["base"] }), null);
  // The push also contains earlier commits.
  assert.equal(mergedHead({ ...merge, before: "older" }), null);
  // Preview moved on after the PR branch was last updated.
  assert.equal(mergedHead({ ...merge, baseInHead: false }), null);
  // The merge commit itself changed files.
  assert.equal(mergedHead({ ...merge, tree: "changed" }), null);
});

test("every job the push needs must have passed", () => {
  assert.equal(passedEveryJob(all, everyJob), true);
  for (const { name } of everyJob) {
    assert.equal(passedEveryJob(all, everyJob.filter((entry) => entry.name !== name)), false, name);
    for (const conclusion of ["skipped", "failure", "cancelled", null]) {
      const jobs = everyJob.map((entry) => (entry.name === name ? job(name, conclusion) : entry));
      assert.equal(passedEveryJob(all, jobs), false, `${name} ${conclusion}`);
    }
  }
  const webOnly = requiredJobs.web.map((name) => job(name));
  assert.equal(passedEveryJob({ web: true, mobile: false }, webOnly), true);
});

test("a run is reused only for a PR into preview with every needed job passed", async () => {
  const pull = { head: { sha: "head" }, base: { ref: "preview" } };
  const api = (pulls, jobs) => async (path) => {
    if (path === "commits/head/pulls") return pulls;
    if (path.startsWith("actions/workflows/quality.yml/runs?head_sha=head&event=pull_request")) return { workflow_runs: [{ id: 1 }] };
    if (path.startsWith("actions/runs/1/jobs")) return { jobs };
    throw new Error(path);
  };
  const find = (pulls, jobs) => findReusableRun({ head: "head", impact: all, api: api(pulls, jobs) });
  assert.deepEqual(await find([pull], everyJob), { id: 1 });
  assert.equal(await find([pull], everyJob.slice(1)), null);
  assert.equal(await find([], everyJob), null);
  assert.equal(await find([pull, { ...pull, base: { ref: "main" } }], everyJob), null);
  assert.equal(await find([{ ...pull, head: { sha: "newer" } }], everyJob), null);
});

test("Quality uses these job names, reuses only on preview, and still saves its caches", () => {
  const quality = readFileSync(".github/workflows/quality.yml", "utf8");
  for (const [app, names] of Object.entries(requiredJobs)) {
    const jobs = quality.split(/\n(?=  [a-z-]+:\n)/).filter((block) => block.includes(`if: needs.impact.outputs.${app} == 'true'`));
    assert.deepEqual(jobs.map((block) => block.match(/^    name: (.+)$/m)[1]).sort(), [...names].sort(), app);
  }
  assert.match(quality, /if: github\.event_name == 'push' && github\.ref == 'refs\/heads\/preview'\n/);
  const cache = quality.slice(quality.indexOf("\n  cache:"));
  assert.match(cache, /if: needs\.impact\.outputs\.reused == 'true'/);
  assert.match(cache, /node-version: \["22", "26"\]/);
});
