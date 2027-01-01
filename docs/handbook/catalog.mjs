// Navigation order, stable URL fragments and canonical sources. A page belongs
// to exactly one group. Related links can cross audiences.
export const sections = {
  home: {
    title: "User Guides",
    groups: [
      "Getting started",
      "Batch walkthroughs",
      "Reference",
      "Inventory",
      "Recipe builder"
    ]
  },
  developer: {
    title: "Developer Docs",
    groups: [
      "Development",
      "API and data",
      "Chat and Premium",
      "Domain rules",
      "Design and content"
    ]
  },
  maintainer: {
    title: "Maintainer Docs",
    groups: ["Documentation", "Releases", "Quality and operations", "Support"]
  }
};
const chapters = [
  "calculating-gravity",
  "calculating-abv",
  "secondary-ingredients",
  "calculating-target-yan",
  "nutrient-schedules-and-amounts",
  "yeast-amount-and-go-ferm",
  "calculating-stabilizers",
  "additives-and-unit-conversions"
];
export const sources = [];
function group(name, folder, rows) {
  for (const [id, file, related] of rows)
    sources.push({ id, group: name, source: folder + file, related });
}
group("Getting started", "docs/guides/", [
  ["start", "start.md", ["first-mead", "fruit-mead"]],
  [
    "first-mead",
    "first-mead.md",
    ["brews", "fruit-mead", "nutrient-schedules-and-amounts"]
  ],
  ["mobile", "mobile.md", ["offline", "hydrometers"]],
  ["account", "account.md", ["mobile", "assistant"]]
]);
group("Batch walkthroughs", "docs/guides/", [
  [
    "fruit-mead",
    "fruit-mead.md",
    ["first-mead", "secondary-ingredients", "calculating-stabilizers"]
  ],
  ["rebrew", "rebrew.md", ["scaling", "costs", "brews"]],
  ["hydrometers", "hydrometers.md", ["brews", "offline"]],
  ["offline", "offline.md", ["mobile", "replay"]],
  ["packaging", "packaging.md", ["sharing", "inventory", "bjcp"]],
  ["bjcp", "bjcp.md", ["packaging", "assistant"]]
]);
group("Reference", "docs/guides/", [
  ["brews", "brews.md", ["first-mead", "fruit-mead", "snapshots"]],
  ["scaling", "scaling.md", ["rebrew", "loss", "costs"]],
  ["calculators", "calculators.md", ["calculating-abv", "loss"]],
  ["sharing", "sharing.md", ["packaging", "qr"]],
  ["assistant", "assistant.md", ["account", "integrations"]]
]);
group("Inventory", "docs/", [
  ["inventory", "guides/inventory.md", ["costs", "transfers", "packaging"]],
  ["costs", "guides/costs.md", ["inventory", "rebrew", "packaging"]],
  ["transfers", "guides/transfers.md", ["workbooks", "inventory"]],
  ["workbooks", "developer/inventory-transfers.md", ["transfers", "stock"]]
]);
group(
  "Recipe builder",
  "apps/web/content/recipe-building/",
  chapters.map((id, i) => [
    id,
    id + "/index.mdx",
    [chapters[i - 1] || "first-mead", chapters[i + 1] || "calculations"]
  ])
);
group("Development", "docs/developer/", [
  ["setup", "setup.md", ["workspaces", "testing"]],
  ["workspaces", "workspaces.md", ["client", "schemas"]],
  ["helper", "bjcp.md", ["bjcp", "testing"]],
  ["integrations", "integrations.md", ["api", "handoff", "wiki"]],
  ["agent-tooling", "agent-tooling.md", ["setup", "writing"]],
  ["crash-reports", "mobile-crash-reports.md", ["mobile", "reminders"]],
  ["app-links", "mobile-app-links.md", ["mobile", "qr"]]
]);
group("API and data", "docs/developer/", [
  ["contract", "api-contract.md", ["api", "client", "schemas"]],
  ["client", "api-client.md", ["contract", "sessions", "replay"]],
  ["sessions", "sessions.md", ["client", "account", "integrations"]],
  ["schemas", "shared-schemas.md", ["contract", "database"]],
  ["database", "database.md", ["contract", "stock"]]
]);
sources.push({
  id: "api",
  title: "API reference",
  group: "API and data",
  source: "apps/web/public/openapi.json",
  related: ["contract", "client"]
});
group("Chat and Premium", "docs/developer/", [
  [
    "chat-architecture",
    "assistant.md",
    ["hosted-chat", "integrations", "handoff"]
  ],
  ["hosted-chat", "hosted-chat.md", ["chat-architecture", "premium"]],
  ["premium", "premium.md", ["hosted-chat", "support", "admin"]],
  ["handoff", "mcp-recipe-draft-handoff.md", ["assistant", "integrations"]]
]);
group("Domain rules", "docs/developer/", [
  [
    "calculations",
    "calculation-boundaries.md",
    ["calculating-gravity", "loss"]
  ],
  ["loss", "recipe-loss-estimate.md", ["calculators", "calculations"]],
  ["brew-domain", "brew-domain.md", ["snapshots", "replay"]],
  ["snapshots", "brew-recipe-snapshots.md", ["brews", "brew-domain"]],
  ["replay", "brew-entry-idempotency.md", ["offline", "api"]],
  ["reminders", "mobile-reminders.md", ["mobile", "sessions"]],
  ["devices", "devices.md", ["hydrometers", "brew-domain", "api"]],
  ["qr", "brew-qr-codes.md", ["sharing", "brew-domain"]],
  ["stock", "inventory-equipment.md", ["inventory", "workbooks"]]
]);
group("Design and content", "", [
  ["design", "docs/developer/design-system.md", ["themes", "workspaces"]],
  ["themes", "docs/developer/design-themes.md", ["design", "translations"]],
  ["wiki", "packages/wiki-knowledge/README.md", ["integrations", "assistant"]]
]);
group("Documentation", "docs/maintainer/", [
  ["writing", "documentation.md", ["testing", "verification"]],
  ["verification", "release-review.md", ["gate", "notes"]],
  ["archive", "records.md", ["writing", "testing"]]
]);
group("Releases", "docs/maintainer/", [
  ["gate", "monthly-release-gate.md", ["verification", "notes"]],
  ["notes", "monthly-release-notes.md", ["emails", "gate"]],
  ["emails", "monthly-release-emails.md", ["notes", "gate"]],
  ["release-jobs", "release-jobs.md", ["gate", "notes"]]
]);
group("Quality and operations", "docs/maintainer/", [
  ["testing", "testing.md", ["impact", "writing"]],
  ["impact", "app-impact.md", ["testing", "overrides"]],
  ["overrides", "ci-check-overrides.md", ["impact", "gate"]],
  ["translations", "translation-workflow.md", ["writing", "themes"]],
  ["operations", "operations.md", ["testing", "verification"]]
]);
group("Support", "docs/maintainer/", [
  ["support", "support.md", ["account", "admin", "premium"]],
  ["admin", "admin.md", ["support", "premium", "operations"]],
  ["data-deletion", "data-deletion.md", ["support", "account"]]
]);

// Match both old and new paths on moves. Multiple topics can be affected.
export const topics = [
  [
    "Site navigation and content",
    ["start", "workspaces", "support"],
    /\/(about|contact|desktop|taplist|privacy-policy|terms-of-service|\[\.\.\.pathName\])\/|navigation\.ts/i
  ],
  [
    "Scheduled jobs",
    ["operations", "emails", "admin"],
    /app\/api\/cron\/|vercel\.json|activityEmailUpdates/i
  ],
  [
    "Recipes and calculators",
    [
      "first-mead",
      "fruit-mead",
      "rebrew",
      "scaling",
      "calculators",
      ...chapters,
      "calculations",
      "loss"
    ],
    /recipe|calculator|extra-calcs|juice|nute-calc|\(tabs\)\/tools\/|\[locale\]\/page\.tsx|packages\/core\/|nutrient|stabili[sz]|yeast|additive|ingredient|tutorial|navigation\.ts/i
  ],
  [
    "Brew tracking",
    [
      "brews",
      "first-mead",
      "fruit-mead",
      "packaging",
      "offline",
      "replay",
      "snapshots",
      "sharing",
      "brew-domain",
      "qr"
    ],
    /brew|outbox|timeline|add-entry|edit-entry|change-stage|packaging|bottling|comment|sharing/i
  ],
  [
    "Inventory and equipment",
    ["inventory", "costs", "packaging", "transfers", "workbooks", "stock"],
    /inventory|equipment|stock|bottling|costs|cost-summary/i
  ],
  [
    "Devices",
    ["hydrometers", "devices", "brews"],
    /hydrometer|ispindel|rapt|tilt/i
  ],
  [
    "Account and membership",
    ["account", "sessions", "premium", "admin", "support", "data-deletion"],
    /premium|credit|billing|stripe|kofi|admin|session|password|reset|auth|login|register|account\/|account-deletion|users\//i
  ],
  [
    "Chat, wiki and connected tools",
    [
      "assistant",
      "integrations",
      "wiki",
      "handoff",
      "chat-architecture",
      "hosted-chat"
    ],
    /chat|mcp|wiki|openai-apps|recipe-agent|integrations\//i
  ],
  ["Style helper", ["bjcp", "helper", "workspaces", "testing"], /bjcp/i],
  [
    "Mobile",
    ["mobile", "reminders", "crash-reports", "app-links", "testing"],
    /^apps\/mobile\/|apple-app-site-association|assetlinks|lib\/app-links/
  ],
  [
    "API and database",
    ["api", "client", "schemas", "contract", "database"],
    /apps\/web\/(app\/api\/|prisma\/|lib\/db\/)|openapi|packages\/(api-|schemas)|docs\/database\/|database-erd/i
  ],
  [
    "Design and language",
    ["design", "themes", "translations"],
    /design|theme|globals\.css|components\/ui\/|i18n|weblate/i
  ],
  [
    "Releases and infrastructure",
    [
      "gate",
      "verification",
      "notes",
      "emails",
      "impact",
      "overrides",
      "operations",
      "release-jobs"
    ],
    /^\.github\/|release|app-impact|quality-impact|quality-reuse|^ops\/|next\.config|vercel|eas-/i
  ],
  [
    "Development and documentation",
    [
      "start",
      "setup",
      "workspaces",
      "agent-tooling",
      "writing",
      "testing",
      "archive"
    ],
    /^docs\/handbook\/|AGENTS\.md$|README\.md$|^scripts\/|package(-lock)?\.json$|tsconfig|docker-compose|^\.agents\//i
  ]
];
