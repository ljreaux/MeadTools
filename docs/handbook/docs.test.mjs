import { execFileSync } from "node:child_process";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { inventory } from "./audit.mjs";
import { classify } from "./impact.mjs";
import { sections, sources } from "./catalog.mjs";
import { validateCatalog, resolveLink, headingIds } from "./validate.mjs";

test("every article is reachable, has a review topic and uses an approved source", () => {
  validateCatalog();
  assert.deepEqual(
    Object.values(sections).map((s) => s.title),
    ["User Guides", "Developer Docs", "Maintainer Docs"],
  );
  for (const { source } of sources) {
    assert.doesNotMatch(
      source,
      /archive\/|reviews\/|plans\/|releases\/|chatbot-evals\/|\.local\.|^\.|\.\.\//,
    );
    assert.ok(existsSync(source), source);
  }
});

test("recipe chapters, local links and section anchors resolve through the catalog", () => {
  assert.equal(resolveLink("docs/guides/start.md", "first-mead.md"), "#first-mead");
  assert.equal(
    resolveLink("x", "/recipe-building/calculating-gravity"),
    "#calculating-gravity",
  );
  assert.equal(
    resolveLink(
      "docs/maintainer/monthly-release-notes.md",
      "monthly-release-gate.md#post-deployment-publication",
    ),
    "#gate/post-deployment-publication",
  );
  assert.throws(
    () => resolveLink("x", "/recipe-building/missing"),
    /invalid route/,
  );
  assert.throws(
    () => resolveLink("docs/guides/start.md", "first-mead.md#absent"),
    /missing heading/,
  );
  assert.throws(
    () => resolveLink("docs/guides/start.md", "gone.md"),
    /missing target/,
  );
  assert.deepEqual(headingIds("## Hello!\n## Hello!"), ["hello", "hello-1"]);
});

test("cross-platform impact includes docs and unmatched changes with no automatic verdict", () => {
  const changes = [
    "apps/mobile/src/outbox/timeline-delivery.ts",
    "docs/guides/offline.md",
    "unknown-feature/new-file.ts",
  ];
  const { areas, unmatched } = classify(changes);
  const brew = areas.find((a) => a.ids.includes("replay"));
  assert.deepEqual(brew.updated, ["offline"]);
  assert.ok(areas.some((a) => a.name === "Mobile"));
  assert.equal(unmatched, 1);
  assert.deepEqual(areas.at(-1).files, changes.slice(-1));
  assert.deepEqual(classify([]), { areas: [], unmatched: 0 });
});
test("a route can require both feature and API review", () => {
  const { areas } = classify([
    "apps/web/app/api/brews/[brew_id]/entries/route.ts",
  ]);
  assert.ok(areas.some((a) => a.ids.includes("contract")));
  assert.ok(areas.some((a) => a.ids.includes("brews")));
  assert.ok(areas.every((a) => a.updated.length === 0));
});
test("repository guides and archived records retain their relative file links", () => {
  for (const { source: path } of inventory()) {
    if (!/\.mdx?$/.test(path)) continue;
    const text = readFileSync(path, "utf8");
    for (const [, url] of text.matchAll(/\]\(([^\s)]+)\)/g)) {
      if (/^(?:https?:|#|mailto:)/.test(url)) continue;
      resolveLink(path, url.replace(/#L\d+(?:-L\d+)?$/, ""));
    }
  }
});

test("the deployable reader is independent of local review data", () => {
  const html = readFileSync("docs/handbook/dist/index.html", "utf8");
  const bundle = JSON.parse(
    html.match(/<script>const book = (.*);<\/script>/)[1],
  );
  for (const key of ["areas", "base", "head", "unmatched"])
    assert.ok(!(key in bundle));
  assert.deepEqual(
    bundle.pages.map((p) => p.source),
    sources.map((p) => p.source),
  );
  assert.ok(
    bundle.operations.some(
      (o) => o.method === "POST" && o.path === "/brews/{brew_id}/entries",
    ),
  );
  for (const page of bundle.pages) {
    for (const [, id] of (page.html || "").matchAll(/href="#([^"]+)"/g)) {
      const [route, anchor] = id.split("/");
      const target = bundle.pages.find((p) => p.id === route);
      assert.ok(target, page.source + " → " + id);
      if (anchor) assert.ok(target.html.includes('id="' + id + '"'), id);
    }
  }
});

test("the local audit links every document to its review references", () => {
  const rows = inventory();
  assert.deepEqual(
    rows.filter((r) => r.id).map((r) => r.id),
    sources.map((p) => p.id),
  );
  for (const row of rows)
    assert.ok(row.paths.length, "Missing review reference for " + row.source);
  assert.ok(
    rows.some((r) => r.source === "docs/archive/mcp/mcp-client-testing-plan.md"),
  );
  assert.ok(!rows.some((r) => r.source.includes(".local.")));
  assert.ok(
    !readFileSync("docs/handbook/dist/index.html", "utf8").includes(
      "meadtools-docs-audit-v1",
    ),
  );
});

test("guide destinations and documented workspace commands exist in this checkout", () => {
  const scripts = new Set(
    [
      ".",
      ...["apps", "packages"].flatMap((dir) =>
        readdirSync(dir).map((name) => dir + "/" + name),
      ),
    ]
      .filter((folder) => existsSync(folder + "/package.json"))
      .flatMap((folder) =>
        Object.keys(
          JSON.parse(readFileSync(folder + "/package.json", "utf8")).scripts ??
            {},
        ),
      ),
  );
  for (const { source, section } of inventory()) {
    if (section === "Records and plans" || !source.endsWith(".md")) continue;
    const body = readFileSync(source, "utf8");
    for (const [, command] of body.matchAll(/\bnpm run ([\w:-]+)/g))
      assert.ok(scripts.has(command), source + " → " + command);
    if (!source.startsWith("docs/guides/")) continue;
    for (const [, route] of body.matchAll(
      /\]\(https:\/\/meadtools\.com\/([\w/-]*)(?:\?[^)]*)?\)/g,
    )) {
      assert.ok(
        ["[locale]/", ""].some((prefix) =>
          existsSync("apps/web/app/" + prefix + route + "/page.tsx"),
        ),
        source + " → /" + route,
      );
    }
  }
});

test("Developer Docs serves the generated offline viewer alongside the reader", () => {
  const site = "docs/handbook/dist/";
  const html = readFileSync(site + "index.html", "utf8");
  assert.match(html, /Interactive ERD/);
  assert.match(html, /Open the interactive database ERD/);
  assert.equal(
    resolveLink("docs/developer/database.md", "../database/erd.html"),
    "erd.html",
  );
  assert.deepEqual(
    readFileSync(site + "erd.html"),
    readFileSync("docs/database/erd.html"),
  );
});

test("the calculator guide links directly to every calculator in web navigation", async () => {
  const { tsImport } = await import("tsx/esm/api");
  const { extraCalculatorLinks } = await tsImport(
    "../../apps/web/lib/navigation.ts",
    import.meta.url,
  );
  const guide = readFileSync("docs/guides/calculators.md", "utf8");
  const destinations = [
    ...guide.matchAll(/\]\(https:\/\/meadtools\.com(\/[^)]+)\)/g),
  ].map(([, url]) => url);
  for (const { path } of extraCalculatorLinks)
    assert.ok(destinations.includes(path), path);
  for (const url of destinations.filter((path) =>
    path.startsWith("/extra-calcs"),
  )) {
    assert.ok(
      extraCalculatorLinks.some((link) => link.path === url),
      url,
    );
    assert.doesNotMatch(
      readFileSync("apps/web/app/[locale]" + url + "/page.tsx", "utf8"),
      /\bredirect\s*\(/,
    );
  }
});

test("web routes, mobile screens and shared package entry points have review topics", () => {
  const paths = execFileSync(
    "git",
    [
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
      "apps/web/app",
      "apps/mobile/src/app",
      "packages",
    ],
    { encoding: "utf8" },
  )
    .split("\0")
    .filter(
      (file) =>
        existsSync(file) &&
        /^(apps\/web\/app\/.*\/(page\.tsx|route\.ts)|apps\/mobile\/src\/app\/.*\.tsx|packages\/[^/]+\/src\/index\.ts)$/.test(
          file,
        ),
    );
  assert.ok(paths.length);
  const { unmatched, areas } = classify(paths);
  assert.equal(
    unmatched,
    0,
    "Map new entry points in catalog.mjs: " +
      (unmatched ? areas.at(-1).files.join(", ") : ""),
  );
  for (const [file, id] of [
    ["apps/web/app/[locale]/page.tsx", "first-mead"],
    ["apps/mobile/src/app/(app)/(tabs)/tools/abv.tsx", "calculators"],
    ["apps/mobile/src/app/(app)/cost-summary.tsx", "costs"],
    ["apps/web/app/api/cron/product-updates/route.ts", "operations"],
  ])
    assert.ok(
      classify([file]).areas.some((area) => area.ids.includes(id)),
      file,
    );
});

// Keep docs/ tidy: a Markdown file is either a reader page or lives in a records folder.
test("every Markdown file under docs is registered or kept as a record", () => {
  const registered = new Set(sources.map((s) => s.source));
  const records = /^docs\/(README\.md$|handbook\/|archive\/|plans\/|releases\/|database\/)/;
  const files = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "docs/*.md"],
    { encoding: "utf8" },
  ).split("\0");
  const loose = files.filter(
    (file) => file && existsSync(file) && !registered.has(file) && !records.test(file),
  );
  assert.deepEqual(
    loose,
    [],
    "Register these in docs/handbook/catalog.mjs or move them to docs/archive/",
  );
});

// Reader pages describe current behavior. Issue numbers and dated results belong in PRs or the archive.
test("reader pages carry no issue references or dated notes", () => {
  const month =
    "January|February|March|April|May|June|July|August|September|October|November|December";
  const dated = new RegExp(`\\b(${month}) \\d{1,2}, 20\\d\\d`);
  const problems = [];
  for (const { source } of sources) {
    if (!/\.mdx?$/.test(source)) continue;
    const prose = readFileSync(source, "utf8")
      .replace(/```[\s\S]*?```/g, "")
      .replace(/`[^`\n]*`/g, "");
    prose.split("\n").forEach((line, i) => {
      if (
        /(?<![\w&/=])#\d{2,4}\b/.test(line) ||
        /\b(issue|PR) #?\d{2,4}\b/i.test(line) ||
        dated.test(line)
      )
        problems.push(`${source}:${i + 1}: ${line.trim().slice(0, 100)}`);
    });
  }
  assert.deepEqual(problems, []);
});

test("the static site ships its sharing assets and excludes previews from indexing", () => {
  const site = "docs/handbook/dist/";
  const html = readFileSync(site + "index.html", "utf8");
  const head = html.slice(0, html.indexOf("</head>"));
  assert.ok(head.includes('<link rel="canonical" href="https://docs.meadtools.com/">'));
  for (const name of ["description", "theme-color", "twitter:card", "twitter:title", "twitter:description", "og:type", "og:url", "og:title", "og:description"]) {
    assert.match(head, new RegExp(`(?:name|property)="${name}" content="[^"]+"`));
  }
  for (const tag of ["twitter:image", "og:image"]) {
    assert.ok(head.includes(`"${tag}" content="https://docs.meadtools.com/icon.png"`));
  }
  for (const file of ["icon.png", "apple-touch-icon.png"]) {
    assert.ok(head.includes(`href="${file}"`));
    assert.ok(existsSync(site + file));
  }
  assert.deepEqual(readdirSync(site).sort(), ["apple-touch-icon.png", "erd.html", "icon.png", "index.html"]);
  const config = JSON.parse(readFileSync("docs/handbook/vercel.json", "utf8"));
  assert.ok(config.headers.some(rule =>
    rule.source === "/(.*)" &&
    rule.missing.some(match => match.type === "host" && match.value === "docs.meadtools.com") &&
    rule.headers.some(header => header.key === "X-Robots-Tag" && header.value === "noindex")
  ));
});

test("a feature branch cannot bootstrap production", () => {
  assert.throws(
    () => execFileSync(process.execPath, ["docs/handbook/build.mjs", "--check"], {
      env: { ...process.env, VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "docs-overhaul" },
      stdio: "pipe",
    }),
    /Only main can publish/,
  );
});
