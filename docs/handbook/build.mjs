import { sections, sources } from "./catalog.mjs";
import { compare } from "./impact.mjs";
import { resolveLink, validateCatalog, headingIds, sourceRef } from "./validate.mjs";
import { posix } from "node:path";
import { copyFileSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import {
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  FlaskConical,
  CodeXml,
  ClipboardCheck,
  Search,
  Menu,
  X,
  House,
  Moon,
  Sun,
  FileText,
} from "lucide-react";

process.chdir(fileURLToPath(new URL("../../", import.meta.url)));
const dir = "docs/handbook/";
const read = (path) => readFileSync(path, "utf8");
const png = (path) =>
  "data:image/png;base64," +
  readFileSync("apps/web/public/" + path).toString("base64");
const [mode, baseRef, headRef] = process.argv.slice(2);
if (mode === "--review" && (!baseRef || !headRef))
  throw Error("Usage: npm run docs:review -- BASE HEAD");
// A new Vercel project can treat its first Git push as production.
if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_GIT_COMMIT_REF !== "main")
  throw Error("Only main can publish MeadTools Docs to production.");
validateCatalog();
for (const page of sources) {
  page.title ??= read(page.source).match(/^# (.+)$/m)?.[1];
  if (!page.title) throw Error("Missing page heading in " + page.source);
}
const lines = [
  "# MeadTools Docs",
  "",
  "[Build the reader](handbook/README.md) · [Update a page](maintainer/documentation.md) · [Review a release](maintainer/release-review.md)",
  "",
  "Generated from the [catalog](handbook/catalog.mjs). Run `npm run docs:index` after changing navigation or titles.",
];
for (const section of Object.values(sections)) {
  lines.push("", "## " + section.title);
  for (const group of section.groups) {
    lines.push("", "### " + group, "");
    for (const p of sources.filter((p) => p.group === group))
      lines.push(
        "- [" + p.title + "](" + posix.relative("docs", p.source) + ")",
      );
  }
}
lines.push(
  "",
  "## Repository collections",
  "",
  "[Past records](maintainer/records.md) · [Plans in progress](plans/) · [Release records](releases/) · [Database dictionary](database/README.md)",
  "",
);
const index = lines.join("\n");
if (mode === "--index") writeFileSync("docs/README.md", index);
if (mode === "--check" && read("docs/README.md") !== index)
  throw Error("Stale Git index. Run npm run docs:index");
const pngChart = png("delle_units_chart.png");
const pages = sources.map((page) => {
  const { source, id } = page;
  if (id === "api") return page;
  const text = read(source);
  const body = text
    .replace(/^# .+$/m, "")
    .replace(
      /<DocImage\s+src="\/delle_units_chart.png"\s+alt="([^"]+)"[^>]*\/>/g,
      "![$1](delle_units_chart.png)",
    );
  if (body.includes("<DocImage")) throw Error("Unsupported chart in " + source);
  const headings = headingIds(body);
  let i = 0;
  const html = renderToStaticMarkup(
    h(
      Markdown,
      {
        remarkPlugins: [gfm],
        urlTransform(url, key) {
          if (key === "src") {
            if (url !== "delle_units_chart.png")
              throw Error("Unsupported image in " + source);
            return url;
          }
          return resolveLink(source, url);
        },
      },
      body,
    ),
  )
    .replaceAll('src="delle_units_chart.png"', 'src="' + pngChart + '"')
    .replace(
      /<h([2-6])>/g,
      (_, level) => `<h${level} id="${id}/${headings[i++]}">`,
    );
  if (i !== headings.length) throw Error("Unexpected headings in " + source);
  return { ...page, html };
});
const spec = sources.find((p) => p.id === "api").source;
const operations = [];
for (const [path, item] of Object.entries(JSON.parse(read(spec)).paths)) {
  for (const [method, op] of Object.entries(item)) {
    if (/^(get|post|put|patch|delete|options|head|trace)$/.test(method))
      operations.push({
        method: method.toUpperCase(),
        path,
        summary: op.summary || op.operationId || "",
      });
  }
}
const icons = Object.fromEntries(
  Object.entries({
    ArrowUpRight,
    ArrowRight,
    BookOpen,
    FlaskConical,
    CodeXml,
    ClipboardCheck,
    Search,
    Menu,
    X,
    House,
    Moon,
    Sun,
    FileText,
  }).map(([key, icon]) => [
    key,
    renderToStaticMarkup(
      h(icon, { size: 19, strokeWidth: 1.7, "aria-hidden": true }),
    ),
  ]),
);
const data = {
  sourceRef,
  pages,
  operations,
  icons,
  sections,
  ...(mode === "--review"
    ? compare(baseRef, headRef, { requireCheckout: true })
    : {}),
  logo: png("assets/logoOnly.png"),
};
const output = read(dir + "template.html")
  .replace(
    "/* styles */",
    () => read("packages/design-tokens/tokens.css") + read(dir + "style.css"),
  )
  .replace("/* data */", () => JSON.stringify(data).replaceAll("<", "\\u003c"))
  .replace("/* reader */", () => read(dir + "reader.js"));
if (mode === "--review") {
  console.log("Documentation review", data.base + ".." + data.head);
  for (const { name, ids, files, updated } of data.areas) {
    console.log("\n" + name + " (" + files.length + " changed paths)");
    console.log(
      "Check:",
      ids.map((id) => pages.find((p) => p.id === id).source).join(", ") ||
        "Inspect for undocumented features",
    );
    console.log("Changed sources:", updated.join(", ") || "none");
    console.log(files.map((f) => "  " + JSON.stringify(f)).join("\n"));
  }
}
const viewer = "docs/database/erd.html";
if (!mode || mode === "--check") {
  mkdirSync(dir + "dist", { recursive: true });
  copyFileSync("apps/web/public/icons/icon-512.png", dir + "dist/icon.png");
  copyFileSync("apps/web/public/icons/apple-touch-icon.png", dir + "dist/apple-touch-icon.png");
  copyFileSync(viewer, dir + "dist/erd.html");
  writeFileSync(dir + "dist/index.html", output);
}
const portable = output
  .replace('href="icon.png"', () => `href="${png("icons/icon-192.png")}"`)
  .replace('href="apple-touch-icon.png"', () => `href="${png("icons/apple-touch-icon.png")}"`);
if (mode !== "--check" && mode !== "--index")
  copyFileSync(viewer, dir + "erd.html");
if (mode === "--review") {
  writeFileSync(dir + "review.html", portable);
  console.log(
    "Open docs/handbook/review.html and choose Maintainer Docs → Release review.",
  );
} else if (!["--check", "--index"].includes(mode))
  writeFileSync(dir + "index.html", portable);
console.log(pages.length, "pages,", operations.length, "API operations");
