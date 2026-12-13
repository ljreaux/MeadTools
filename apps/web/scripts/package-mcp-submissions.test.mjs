import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { isMobileQualityAffected, readQualitySnapshot } from "../../../scripts/quality-impact.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const brewingSkillFiles = ["skills/meadtools-brewing/SKILL.md", "skills/meadtools-brewing/agents/openai.yaml"];

test("web MCP packaging changes do not select Mobile quality", () => {
  // Impact discovery runs at the repository root in CI, while npm workspace
  // tests start in apps/web. Preserve that context without changing the helper.
  const previous = process.cwd();
  let snapshot;
  try {
    process.chdir(root);
    snapshot = readQualitySnapshot("HEAD");
  } finally {
    process.chdir(previous);
  }
  assert.equal(isMobileQualityAffected([
    "apps/web/package.json",
    "apps/web/scripts/package-mcp-submissions.mjs",
    "apps/web/scripts/package-mcp-submissions.test.mjs",
    "apps/web/components/account/McpGuide.tsx",
    "packages/i18n/locales/en/default.json",
    "packages/recipe-agent/src/index.ts"
  ], snapshot, snapshot), false);
  assert.equal(isMobileQualityAffected(["apps/mobile/package.json"], snapshot, snapshot), true);
});

test("MCP packages are reproducible across timezones and preserve distinct install formats", async () => {
  const temporary = await mkdtemp(path.join(tmpdir(), "meadtools-package-test-"));
  try {
    const outputs = [path.join(temporary, "first"), path.join(temporary, "second")];
    for (const [index, output] of outputs.entries()) {
      execFileSync(process.execPath, ["apps/web/scripts/package-mcp-submissions.mjs", output, "--no-public"], {
        cwd: root,
        env: { ...process.env, TZ: index === 0 ? "UTC" : "America/Chicago" }
      });
    }
    const first = JSON.parse(await readFile(path.join(outputs[0], "inventory.json"), "utf8"));
    const second = JSON.parse(await readFile(path.join(outputs[1], "inventory.json"), "utf8"));
    assert.deepEqual(first, second);
    assert.equal(first.artifacts.length, 5);
    for (const artifact of first.artifacts) {
      assert.deepEqual(
        await readFile(path.join(outputs[0], artifact.name)),
        await readFile(path.join(outputs[1], artifact.name)),
        artifact.name
      );
    }
    const readEntry = (zip, file) => JSON.parse(execFileSync("unzip", [
      "-p", path.join(outputs[0], zip), file
    ], { encoding: "utf8" }));
    for (const artifact of first.artifacts.filter(({ name }) => name.includes("chatgpt"))) {
      assert.ok(!artifact.files.includes(".app.json"), artifact.name);
      const portable = readEntry(artifact.name, "plugin.json");
      assert.equal(portable.apps, undefined);
      assert.equal(portable.extensions["com.openai"].apps, undefined);
      for (const file of brewingSkillFiles) {
        const packaged = execFileSync("unzip", ["-p", path.join(outputs[0], artifact.name), file]);
        assert.deepEqual(packaged, await readFile(path.join(root, "integrations/chatgpt/meadtools", file)), `${artifact.name}: ${file}`);
      }
    }
    const claude = readEntry("meadtools-claude-0.1.0.zip", ".mcp.json");
    assert.deepEqual(claude.mcpServers.meadtools, { type: "http", url: "https://meadtools.com/mcp" });
    assert.equal(readEntry("meadtools-claude-0.1.0.zip", ".claude-plugin/plugin.json").name, "meadtools");
    const customer = readEntry("meadtools-chatgpt-0.1.0.zip", "plugin.json");
    assert.equal(customer.extensions["com.openai"].review, undefined);
    const review = readEntry("meadtools-chatgpt-0.1.0-draft.zip", "plugin.json");
    assert.equal(review.extensions["com.openai"].review.test_cases.positive.length, 5);
    assert.match(review.extensions["com.openai"].review.demo_recording_url, /^https:\/\/.+\.mp4$/);
    const reviewMcp = readEntry("meadtools-chatgpt-0.1.0-draft.zip", "mcp.json");
    assert.equal(reviewMcp.mcpServers.meadtools.extensions["com.openai"].auth.client.mode, "dcr");
    assert.deepEqual(reviewMcp.mcpServers.meadtools.extensions["com.openai"].auth, {
      type: "oauth",
      authorizationUrl: "https://meadtools.com/oauth/authorize",
      tokenUrl: "https://meadtools.com/oauth/token",
      registrationUrl: "https://meadtools.com/oauth/register",
      client: { mode: "dcr" }
    });

    const workspaceZip = "meadtools-chatgpt-0.1.1-workspace-test.zip";
    const workspace = readEntry(workspaceZip, "plugin.json");
    assert.equal(workspace.name, review.name);
    assert.equal(workspace.version, "0.1.1");
    assert.equal(workspace.extensions["com.openai"].apps, undefined);
    assert.equal(workspace.extensions["com.openai"].review, undefined);
    assert.deepEqual(readEntry(workspaceZip, "mcp.json").mcpServers, {
      meadtools: { type: "streamable-http", url: "https://meadtools.com/mcp" }
    });
    const workspaceArtifact = first.artifacts.find(({ name }) => name === workspaceZip);
    assert.equal(workspaceArtifact.customerDownload, false);
    assert.deepEqual(workspaceArtifact.files, ["assets/composer-icon.png", "assets/logo.png", "mcp.json", "plugin.json", ...brewingSkillFiles]);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});
