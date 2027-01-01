import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { sections, sources } from "./catalog.mjs";

// Keep these paths relative to the checkout so reviewers see the candidate,
// including uncommitted edits. No audit data goes into the reader bundle.
const references = new Map();
function check(ids, ...paths) {
  for (const id of ids.split(" ")) references.set(id, paths);
}
check(
  "start first-mead fruit-mead rebrew",
  "packages/recipe-builder/src/primary-targets.ts",
  "apps/web/components/recipeBuilder"
);
check(
  "account support",
  "apps/web/lib/db/premium-access.ts",
  "apps/web/lib/db/chat-access.ts",
  "apps/web/app/[locale]/account-deletion/page.tsx"
);
check(
  "scaling",
  "packages/recipe-builder/src/state.ts",
  "apps/web/components/recipeBuilder/ScaleRecipeForm.tsx",
  "apps/mobile/src/components/recipe-pdf-actions.tsx"
);
check(
  "packaging",
  "apps/web/components/brews/stages/PackagedStagePanel.tsx",
  "apps/web/components/brews/BottlingInventoryReview.tsx",
  "apps/mobile/src/app/(app)/bottling.tsx"
);
check(
  "costs",
  "packages/inventory-domain/src/costing.ts",
  "apps/web/lib/db/inventory-costs.ts"
);
check(
  "sessions",
  "apps/web/lib/userAccessFunctions.ts",
  "apps/mobile/src/providers/app-providers.tsx"
);
check(
  "devices",
  "apps/web/components/brews/BrewTimelineCharts.tsx",
  "apps/web/lib/db/iSpindel.ts"
);
check(
  "admin",
  "apps/web/components/admin/EstimatedAbvRebuild.tsx",
  "apps/web/app/api/admin/maintenance/rebuild-estimated-abv/route.ts"
);
check("mobile", "apps/mobile/src/app");
check(
  "reminders",
  "apps/mobile/src/reminders/brew-reminders.ts",
  "apps/mobile/src/reminders/reminder-history.ts",
  "apps/mobile/src/reminders/nutrient-schedule.ts"
);
check(
  "crash-reports",
  "apps/mobile/src/crash-reporting/scrub.ts",
  "apps/mobile/src/crash-reporting/options.ts",
  "apps/mobile/metro.config.js"
);
check(
  "app-links",
  "apps/web/lib/app-links.ts",
  "apps/mobile/src/linking/app-links.ts"
);
check(
  "brews brew-domain",
  "packages/brew-domain/src/stage-flow.ts",
  "packages/brew-domain/src/timeline.ts"
);
check(
  "offline",
  "apps/mobile/src/outbox/timeline-delivery.ts",
  "apps/mobile/src/outbox/entry-outbox.ts"
);
check(
  "sharing qr",
  "packages/brew-domain/src/qr.ts",
  "apps/mobile/src/app/(app)/scan-brew.tsx",
  "apps/web/lib/brews/qrDestination.ts"
);
check(
  "inventory stock",
  "packages/inventory-domain/src/access.ts",
  "apps/web/lib/db/inventory.ts",
  "apps/web/lib/db/equipment.ts"
);
check(
  "transfers workbooks",
  "packages/inventory-domain/src/collection-transfer.ts",
  "apps/web/lib/brews/inventorySpreadsheet.ts"
);
check(
  "calculators",
  "apps/web/lib/navigation.ts",
  "packages/core/src/extra-calculators.ts"
);
check(
  "hydrometers",
  "packages/brew-domain/src/hydrometer-setup.ts",
  "apps/web/app/api/hydrometer"
);
check(
  "assistant integrations",
  "apps/web/lib/mcp/access.ts",
  "apps/web/lib/mcp/server.ts",
  "apps/web/lib/db/chat-access.ts"
);
check("bjcp helper", "apps/bjcp-helper/src", "packages/bjcp-domain/src");
check(
  "calculating-gravity calculating-abv secondary-ingredients calculations",
  "packages/core/src/gravity.ts",
  "packages/core/src/recipe.ts",
  "packages/core/src/derived.ts"
);
check(
  "calculating-target-yan nutrient-schedules-and-amounts yeast-amount-and-go-ferm",
  "packages/core/src/nutrients.ts"
);
check("calculating-stabilizers", "packages/core/src/derived.ts");
check(
  "additives-and-unit-conversions",
  "packages/core/src/recipe.ts",
  "packages/recipe-builder/src/state.ts"
);
check("setup", "scripts/dev-setup.mjs", "package.json");
check("workspaces testing", "package.json", ".github/workflows/quality.yml");
check(
  "chat-architecture",
  "apps/web/app/api/chat",
  "packages/recipe-agent/src"
);
check(
  "contract api",
  "apps/web/next.openapi.json",
  "apps/web/app/api",
  "packages/api-contract/src"
);
check("client", "packages/api-client/src");
check("schemas", "packages/schemas/src");
check(
  "database",
  "apps/web/prisma/schema.prisma",
  "scripts/generate-database-erd.mjs"
);
check("loss", "packages/core/src/loss.ts");
check("snapshots", "packages/brew-domain/src/recipe-snapshot.ts");
check("replay", "apps/web/lib/brews/createBrewEntryIdempotently.ts");
check(
  "handoff",
  "apps/web/lib/mcp/draft-link.ts",
  "apps/web/lib/mcp/draft-store.ts"
);
check(
  "design themes",
  "packages/design-tokens/tokens.css",
  "apps/web/lib/design-themes.ts"
);
check("wiki", "packages/wiki-knowledge/src");
check(
  "writing archive",
  "docs/handbook/catalog.mjs",
  "docs/handbook/validate.mjs"
);
check(
  "gate verification",
  "scripts/monthly-release-window.mjs",
  "docs/handbook/impact.mjs"
);
check(
  "notes",
  "scripts/check-pr-release-notes.mjs",
  "apps/web/lib/release-notes.ts",
  "scripts/prepare-release-artifacts.mjs"
);
check(
  "emails",
  "apps/web/app/api/release-emails",
  "apps/web/lib/db/release-email-preferences.ts",
  "apps/web/app/api/cron/product-updates/route.ts",
  "apps/web/lib/db/product-update-email.ts"
);
check(
  "impact overrides",
  "scripts/app-impact.mjs",
  "scripts/quality-impact.mjs",
  "scripts/quality-reuse.mjs",
  ".github/workflows/quality.yml"
);
check(
  "translations",
  "scripts/weblate-approval.mjs",
  "packages/i18n/locales/en"
);
check("operations", "vercel.json", ".github/workflows");
check(
  "agent-tooling",
  "AGENTS.md",
  ".agents/skills/meadtools-monthly-release/SKILL.md"
);
check(
  "hosted-chat",
  "apps/web/lib/ai/chat-config.ts",
  "apps/web/lib/db/chat-access.ts",
  "packages/chat-domain/src/index.ts",
  "packages/credit-accounting/src/index.ts"
);
check(
  "premium",
  "apps/web/lib/db/premium-access.ts",
  "packages/premium-domain/src/index.ts",
  "apps/web/lib/billing/premium-allowances.ts",
  "apps/web/lib/billing/kofi-premium.ts"
);
check(
  "data-deletion",
  "apps/web/prisma/schema.prisma",
  "apps/web/public/privacy-policy.html"
);
check("release-jobs", ".agents/skills/meadtools-monthly-release/SKILL.md");
// Companion material also needs a concrete reference, even when it is
// retained only to explain a past decision or deployment.
const companions = [
  [/test-organization/, "apps/web/package.json"],
  [/monthly-release|^docs\/releases\//, "scripts/monthly-release-window.mjs"],
  [
    /^integrations\/|marketplace|plugin-distribution/,
    "apps/web/scripts/package-mcp-submissions.mjs"
  ],
  [/mcp-account-reads/, "packages/recipe-agent/src/account-reads.ts"],
  [/mcp-public-reads/, "packages/recipe-agent/src/public-reads.ts"],
  [/mcp-public-local/, "apps/web/scripts/seed-mcp-public-local.mjs"],
  [/mcp-data-deletion/, "apps/web/prisma/schema.prisma"],
  [/mcp-calculators/, "packages/recipe-agent/src/calculator-tools.ts"],
  [/mcp-/, "apps/web/lib/mcp/server.ts"],
  [/admin-premium/, "apps/web/lib/db/admin-premium.ts"],
  [/annual-premium/, "apps/web/lib/billing/premium-allowances.ts"],
  [/kofi-supporter/, "apps/web/scripts/import-kofi-supporters.ts"],
  [/chatbot-deployment/, "apps/web/lib/ai/chat-config.ts"],
  [
    /bjcp-(classification|rollout|chat-evaluation)/,
    "apps/web/lib/bjcp-chat-service.ts"
  ],
  [/bjcp/, "apps/bjcp-helper/src/lib/api.ts"],
  [/^docs\/archive\/mobile|mobile-features|mobile-tablet/, "apps/mobile/src"],
  [/^docs\/archive\/(qa|chat)\/|hosted-chatbot/, "apps/web/lib/ai"],
  [
    /documentation-overhaul|^docs\/archive\/reviews\/inventory/,
    "docs/handbook/catalog.mjs"
  ],
  [/^docs\/archive\/reviews\//, "apps/web/lib/ai"],
  [/inventory/, "packages/inventory-domain/src"],
  [
    /brew-image|recipe-and-brew-covers/,
    "packages/api-contract/src/zod/brew-images.ts"
  ],
  [/database|hardening/, "apps/web/prisma/migrations"],
  [/api-contract-history/, "packages/api-contract/test/openapi-parity.test.ts"],
  [
    /^docs\/(handbook|archive\/plans\/documentation-overhaul)|^docs\/README/,
    "docs/handbook/build.mjs"
  ],
  [/agent-tooling/, ".gitignore"],
  [/^ops\/weblate/, "ops/weblate/compose.production.yml"],
  [
    /^apps\/web\/content\/.*release-notes/,
    "apps/web/app/[locale]/release-notes/[slug]/page.tsx"
  ],
  [/^apps\/web\/content\//, "apps/web/app/[locale]/[...pathName]/page.tsx"],
  [/^apps\/mobile\//, "apps/mobile/.eas/workflows/create-preview-builds.yml"],
  [/^packages\/i18n/, "packages/i18n/src"],
  [/^packages\/design-tokens/, "packages/design-tokens/tokens.css"],
  [/build-comparison/, "scripts/run-next.mjs"],
  [/^(apps\/web\/)?(README|AGENTS|CLAUDE)\.md$/, "package.json"]
];
export function inventory() {
  const rows = sources.map(({ id, source, group, title }) => {
    const paths = references.get(id);
    if (!paths) throw Error("Add review evidence for " + id);
    return {
      id,
      source,
      paths,
      section: Object.values(sections).find((s) => s.groups.includes(group))
        .title,
      title: title || readFileSync(source, "utf8").match(/^# (.+)$/m)[1]
    };
  });
  const files = execFileSync(
    "git",
    [
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
      "*.md",
      "*.mdx"
    ],
    { encoding: "utf8" }
  ).split("\0");
  for (const source of files.sort()) {
    if (
      !source ||
      !existsSync(source) ||
      source.includes(".local.") ||
      rows.some((r) => r.source === source) ||
      (source.startsWith(".agents/skills/") &&
        !source.includes("meadtools-monthly-release/"))
    )
      continue;

    const historical =
      /^docs\/(archive|plans|reviews|qa|releases|chatbot-evals)\/|\/legacy\/|onion-mead-results|content\/release-notes/.test(
        source
      ) && !source.endsWith("monthly-record-template.md");
    const code = companions.find(([pattern]) => pattern.test(source))?.[1];
    rows.push({
      source,
      section: historical ? "Records and plans" : "Repository guides",
      title: source,
      paths: code ? [code] : []
    });
  }
  for (const row of rows)
    for (const path of row.paths)
      if (!existsSync(path)) throw Error("Missing review reference " + path);
  return rows;
}
if (process.argv.includes("--write")) {
  const rows = inventory();
  const read = (path) => readFileSync(path, "utf8");
  writeFileSync(
    "docs/handbook/audit.html",
    read("docs/handbook/audit-template.html")
      .replace("/* tokens */", () => read("packages/design-tokens/tokens.css"))
      .replace('"REVIEW_ROWS"', () =>
        JSON.stringify(rows).replaceAll("<", "\\u003c")
      )
  );
  console.log(rows.length + " documents in docs/handbook/audit.html");
}
