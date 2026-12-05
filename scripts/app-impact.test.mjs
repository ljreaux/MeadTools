import assert from "node:assert/strict";
import test from "node:test";

import {
  addsDatedReleaseNoteEntry,
  classifyAppImpact,
  hasWeblateTranslationBatch,
  hasSkipWebCheckLabel,
  isTargetAffected,
  isWeblateTranslationBatch,
  shouldSkipVercelWebPreview,
} from "./app-impact.mjs";

test("app-local changes affect only their app", () => {
  assert.deepEqual(classifyAppImpact(["apps/mobile/app/index.tsx"]), {
    web: false,
    mobile: true,
    desktop: false,
    "bjcp-helper": false,
  });

  assert.deepEqual(classifyAppImpact(["apps/web/app/page.tsx"]), {
    web: true,
    mobile: false,
    desktop: false,
    "bjcp-helper": false,
  });
});

test("shared packages and root dependencies affect every app", () => {
  for (const changedPath of [
    "packages/core/src/index.ts",
    "package.json",
    "tsconfig.base.json",
  ]) {
    assert.deepEqual(classifyAppImpact([changedPath]), {
      web: true,
      mobile: true,
      desktop: true,
      "bjcp-helper": true,
    });
  }
});

test("German translation corrections rebuild every app", () => {
  assert.deepEqual(
    classifyAppImpact([
      "packages/i18n/locales/de/default.json",
      "packages/i18n/locales/de/YeastTable.json",
    ]),
    {
      web: true,
      mobile: true,
      desktop: true,
      "bjcp-helper": true,
    },
  );
});

test("German translation corrections rebuild every app even with an app-local change", () => {
  assert.deepEqual(
    classifyAppImpact([
      "apps/web/app/page.tsx",
      "packages/i18n/locales/de/default.json",
    ]),
    {
      web: true,
      mobile: true,
      desktop: true,
      "bjcp-helper": true,
    },
  );
});

test("a preview source change waits for Weblate when English changes", () => {
  assert.deepEqual(
    classifyAppImpact(
      ["apps/web/app/page.tsx", "packages/i18n/locales/en/default.json"],
      { deferForWeblate: true },
    ),
    { web: false, mobile: false, desktop: false, "bjcp-helper": false },
  );
});

test("a preview schema migration deploys compatible Web code before Weblate", () => {
  assert.deepEqual(
    classifyAppImpact(
      [
        "apps/web/prisma/migrations/20261004190000_consolidate_product_update_consent/migration.sql",
        "apps/web/app/api/account/release-emails/route.ts",
        "packages/i18n/locales/en/default.json",
      ],
      { deferForWeblate: true },
    ),
    { web: true, mobile: false, desktop: false, "bjcp-helper": false },
  );
});

test("a Weblate follow-up releases one complete build", () => {
  assert.deepEqual(
    classifyAppImpact(["packages/i18n/locales/de/default.json"], {
      deferForWeblate: true,
      isWeblateTranslationBatch: true,
    }),
    { web: true, mobile: true, desktop: true, "bjcp-helper": true },
  );
});

test("recognizes native Weblate batches after an English source update", () => {
  assert.equal(
    isWeblateTranslationBatch(
      "chore(l10n): update German translation",
      ["packages/i18n/locales/de/default.json"],
      ["packages/i18n/locales/en/default.json"],
    ),
    true,
  );
  assert.equal(
    isWeblateTranslationBatch(
      "fix: adjust German copy",
      ["packages/i18n/locales/de/default.json"],
      [],
    ),
    false,
  );
});

test("recognizes a Weblate batch anywhere in a multi-commit push", () => {
  assert.equal(
    hasWeblateTranslationBatch([
      {
        message:
          "chore(l10n): update German translation\n\nTranslation-Batch: weblate-auto",
        changedPaths: ["packages/i18n/locales/de/default.json"],
        sourceChangedPaths: [],
      },
      {
        message: "chore(l10n): update Lithuanian translation",
        changedPaths: ["packages/i18n/locales/lt/default.json"],
        sourceChangedPaths: [],
      },
    ]),
    true,
  );
});

const publishedNotes = {
  releaseNotes: {
    title: "Release notes",
    entries: {
      "2026-11-02": { title: "November 2026", summary: "Earlier release." },
    },
  },
};
const publicationNotes = {
  releaseNotes: {
    ...publishedNotes.releaseNotes,
    entries: {
      ...publishedNotes.releaseNotes.entries,
      "2026-11-09": { title: "November 9, 2026", summary: "Launch notes." },
    },
  },
};
const publicationPaths = [
  "packages/i18n/locales/en/default.json",
  "docs/releases/2026-11.md",
];

test("recognizes only an added dated release-note entry", () => {
  assert.equal(addsDatedReleaseNoteEntry(publishedNotes, publicationNotes), true);
  assert.equal(addsDatedReleaseNoteEntry(null, publicationNotes), true);
  assert.equal(addsDatedReleaseNoteEntry(publishedNotes, publishedNotes), false);
  assert.equal(
    addsDatedReleaseNoteEntry(publishedNotes, {
      releaseNotes: {
        ...publishedNotes.releaseNotes,
        title: "Product release notes",
        entries: {
          "2026-11-02": { title: "November 2026", summary: "Corrected." },
        },
      },
    }),
    false,
  );
  assert.equal(
    addsDatedReleaseNoteEntry(publishedNotes, {
      releaseNotes: {
        ...publishedNotes.releaseNotes,
        entries: { ...publishedNotes.releaseNotes.entries, draft: {} },
      },
    }),
    false,
  );
});

test("an English release-note publication on main builds Web", () => {
  assert.deepEqual(
    classifyAppImpact(publicationPaths, { publishesReleaseNotes: true }),
    { web: true, mobile: false, desktop: false, "bjcp-helper": false },
  );
});

test("the same release-note publication on preview still waits for Weblate", () => {
  assert.deepEqual(
    classifyAppImpact(publicationPaths, {
      deferForWeblate: true,
      publishesReleaseNotes: true,
    }),
    { web: false, mobile: false, desktop: false, "bjcp-helper": false },
  );
});

test("an ordinary English string change on main does not build", () => {
  assert.deepEqual(
    classifyAppImpact(["packages/i18n/locales/en/default.json"]),
    { web: false, mobile: false, desktop: false, "bjcp-helper": false },
  );
  // A dated entry elsewhere in the range does not count without the notes file.
  assert.deepEqual(
    classifyAppImpact(["packages/i18n/locales/en/YeastTable.json"], {
      publishesReleaseNotes: true,
    }),
    { web: false, mobile: false, desktop: false, "bjcp-helper": false },
  );
});

test("German changes still build every app alongside a publication", () => {
  assert.deepEqual(
    classifyAppImpact(
      [...publicationPaths, "packages/i18n/locales/de/default.json"],
      { publishesReleaseNotes: true },
    ),
    { web: true, mobile: true, desktop: true, "bjcp-helper": true },
  );
});

test("skip-web-check skips only the matching Vercel pull request preview", async () => {
  assert.equal(hasSkipWebCheckLabel([{ name: "skip-web-check" }]), true);
  assert.equal(hasSkipWebCheckLabel([{ name: "skip-mobile-check" }]), false);

  assert.equal(
    await shouldSkipVercelWebPreview(
      {
        pullRequestId: "383",
        repositoryOwner: "ljreaux",
        repositorySlug: "MeadTools",
      },
      async () => ({
        ok: true,
        json: async () => ({ labels: [{ name: "skip-web-check" }] }),
      }),
    ),
    true,
  );

  assert.equal(
    await shouldSkipVercelWebPreview(
      {
        pullRequestId: "383",
        repositoryOwner: "ljreaux",
        repositorySlug: "MeadTools",
      },
      async () => ({ ok: false }),
    ),
    false,
  );
});

test("the migration build pause overrides every affected app", () => {
  assert.deepEqual(
    classifyAppImpact(["apps/web/app/page.tsx"], { buildsPaused: true }),
    {
      web: false,
      mobile: false,
      desktop: false,
      "bjcp-helper": false,
    },
  );
});

test("an app manifest and lockfile change affect only that app", () => {
  assert.deepEqual(
    classifyAppImpact(["apps/mobile/package.json", "package-lock.json"]),
    {
      web: false,
      mobile: true,
      desktop: false,
      "bjcp-helper": false,
    },
  );

  assert.deepEqual(
    classifyAppImpact(["apps/web/package.json", "package-lock.json"]),
    {
      web: true,
      mobile: false,
      desktop: false,
      "bjcp-helper": false,
    },
  );
});

test("multiple app manifests and a lockfile affect each changed app", () => {
  assert.deepEqual(
    classifyAppImpact([
      "apps/mobile/package.json",
      "apps/web/package.json",
      "package-lock.json",
    ]),
    {
      web: true,
      mobile: true,
      desktop: false,
      "bjcp-helper": false,
    },
  );
});

test("unexplained lockfile changes safely affect every app", () => {
  for (const changedPaths of [
    ["package-lock.json"],
    ["README.md", "package-lock.json"],
    ["apps/mobile/src/app/index.tsx", "package-lock.json"],
  ]) {
    assert.deepEqual(classifyAppImpact(changedPaths), {
      web: true,
      mobile: true,
      desktop: true,
      "bjcp-helper": true,
    });
  }
});

test("deployment configuration affects its target", () => {
  assert.equal(isTargetAffected("web", ["vercel.json"]), true);
  assert.equal(isTargetAffected("mobile", ["vercel.json"]), false);
});

test("documentation and workflow-only changes do not rebuild apps", () => {
  assert.deepEqual(
    classifyAppImpact([
      "README.md",
      "docs/mobile-app-features.md",
      ".github/workflows/quality.yml",
    ]),
    {
      web: false,
      mobile: false,
      desktop: false,
      "bjcp-helper": false,
    },
  );
});

test("rejects unknown targets", () => {
  assert.throws(
    () => isTargetAffected("watch", ["apps/watch/app.tsx"]),
    /Unknown target/,
  );
});

test("helper-only changes build and validate the independent helper", () => {
  for (const file of ["apps/bjcp-helper/src/App.tsx", "apps/bjcp-helper/vercel.json", "apps/bjcp-helper/package.json"]) {
    assert.deepEqual(classifyAppImpact([file]), {
      web: false, mobile: false, desktop: false, "bjcp-helper": true,
    });
  }
  assert.equal(classifyAppImpact(["packages/bjcp-domain/src/styles.ts"])["bjcp-helper"], true);
  assert.equal(classifyAppImpact(["apps/bjcp-helper/src/App.tsx"], { buildsPaused: true })["bjcp-helper"], false);
});

test("helper manifest explains its workspace lockfile change", () => {
  assert.deepEqual(classifyAppImpact(["apps/bjcp-helper/package.json", "package-lock.json"]), {
    web: false, mobile: false, desktop: false, "bjcp-helper": true,
  });
});
