import { spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const API = "https://api.github.com/repos/ljreaux/MeadTools";
const BUILD_LABEL = "build-mobile-production";
const ATTEMPTS = 5;
const MINUTE = 60_000;

// EAS jobs have no GitHub token, but the repository is public.
async function readPullsForCommit(sha) {
  const response = await fetch(`${API}/commits/${sha}/pulls`, {
    headers: { Accept: "application/vnd.github+json" },
    signal: AbortSignal.timeout(20_000)
  });
  if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
  return response.json();
}

/**
 * Whether the PR merged as this main commit has the production build label.
 * GitHub can link a new merge commit to its PR late or limit anonymous
 * requests, so it retries. A lasting error throws: a labeled release must not
 * be skipped in silence.
 */
export async function releaseHasBuildLabel(
  sha,
  { readPulls = readPullsForCommit, wait = delay, log = console.error } = {}
) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const pr = (await readPulls(sha)).find(
        ({ base, merged_at, merge_commit_sha }) =>
          base.ref === "main" && merged_at && merge_commit_sha === sha
      );
      if (pr) return pr.labels.some(({ name }) => name === BUILD_LABEL);
      log(`No merged main PR found for ${sha}`);
      if (attempt === ATTEMPTS) return false;
    } catch (error) {
      log(error.message);
      if (attempt === ATTEMPTS) throw error;
    }
    await wait(MINUTE);
  }
}

async function main() {
  // Starting the workflow by hand is its own approval.
  if (process.env.EAS_EVENT_NAME === "workflow_dispatch") {
    process.stdout.write("true\n");
    return;
  }
  const { stdout } = spawnSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8"
  });
  const sha = stdout?.trim() ?? "";
  if (!/^[0-9a-f]{40}$/.test(sha)) {
    throw new Error("Could not read the checked-out commit");
  }
  process.stdout.write(`${await releaseHasBuildLabel(sha)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
