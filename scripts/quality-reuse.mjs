import { spawnSync } from "node:child_process";
import { appendFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

// Quality jobs each affected app needs. Names must match quality.yml.
export const requiredJobs = {
  web: [
    "Lint, typecheck and verify generated files",
    "Run tests and verify PostgreSQL",
    "Verify inventory transactions on PostgreSQL",
  ],
  mobile: ["Typecheck and export mobile"],
  "bjcp-helper": ["Build, lint, typecheck, and test BJCP helper"],
};

// The merged PR head, when the push is one merge that added nothing to it.
// The PR head must already contain preview, so its test merge had this tree.
export function mergedHead({ before, parents, baseInHead, tree, headTree }) {
  const [base, head] = parents;
  if (parents.length !== 2 || base !== before) return null;
  return baseInHead && tree === headTree ? head : null;
}

// Skipped, missing and failed jobs all count as not passed.
export function passedEveryJob(impact, jobs) {
  const passed = new Set(
    jobs.filter((job) => job.conclusion === "success").map((job) => job.name),
  );
  return Object.entries(requiredJobs)
    .filter(([app]) => impact[app])
    .every(([, names]) => names.every((name) => passed.has(name)));
}

export async function findReusableRun({ head, impact, api }) {
  // A PR into another branch was tested against different code.
  const pulls = (await api(`commits/${head}/pulls`)).filter(
    (pull) => pull.head.sha === head,
  );
  if (!pulls.length || pulls.some((pull) => pull.base.ref !== "preview")) return null;

  const { workflow_runs: runs } = await api(
    `actions/workflows/quality.yml/runs?head_sha=${head}&event=pull_request&status=success&per_page=5`,
  );
  for (const run of runs) {
    const { jobs } = await api(`actions/runs/${run.id}/jobs?filter=latest&per_page=100`);
    if (passedEveryJob(impact, jobs)) return run;
  }
  return null;
}

function git(...args) {
  const result = spawnSync("git", args, { encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr.trim() || `git ${args[0]} failed`);
  return result.stdout.trim();
}

export function readPush(before, after) {
  const parents = git("show", "-s", "--format=%P", after).split(" ").filter(Boolean);
  if (parents.length !== 2) return { before, parents };
  const [base, head] = parents;
  return {
    before,
    parents,
    baseInHead: spawnSync("git", ["merge-base", "--is-ancestor", base, head]).status === 0,
    tree: git("rev-parse", `${after}^{tree}`),
    headTree: git("rev-parse", `${head}^{tree}`),
  };
}

async function run() {
  let reused = null;
  try {
    const { PUSH_BEFORE, PUSH_AFTER, IMPACT, GITHUB_REPOSITORY, GITHUB_TOKEN } = process.env;
    const head = mergedHead(readPush(PUSH_BEFORE, PUSH_AFTER));
    if (head) {
      reused = await findReusableRun({
        head,
        impact: Object.fromEntries(
          Object.entries(JSON.parse(IMPACT)).map(([app, value]) => [app, value === "true"]),
        ),
        api: async (path) => {
          const response = await fetch(
            `https://api.github.com/repos/${GITHUB_REPOSITORY}/${path}`,
            {
              headers: {
                Accept: "application/vnd.github+json",
                Authorization: `Bearer ${GITHUB_TOKEN}`,
              },
              signal: AbortSignal.timeout(10_000),
            },
          );
          if (!response.ok) throw new Error(`GitHub returned ${response.status} for ${path}`);
          return response.json();
        },
      });
    }
  } catch (error) {
    // Uncertainty always means testing again.
    console.warn(`::warning::Could not check for an earlier run: ${error.message}`);
  }
  const summary = reused
    ? `This exact code already passed in ${reused.html_url}, so its checks were not repeated.`
    : "No passing run of this exact code was found. Running every affected check.";
  console.log(summary);
  await appendFile(process.env.GITHUB_OUTPUT, `reused=${Boolean(reused)}\n`);
  await appendFile(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run();
