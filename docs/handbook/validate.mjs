import { existsSync, statSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { sections, sources, topics } from "./catalog.mjs";

// Vercel previews need source links that work before a release reaches main.
export const sourceRef = /^[a-f0-9]{40}$/.test(process.env.VERCEL_GIT_COMMIT_SHA)
  ? process.env.VERCEL_GIT_COMMIT_SHA
  : "main";

export function validateCatalog() {
  const groups = Object.values(sections).flatMap((s) => s.groups);
  const ids = new Set(sources.map((p) => p.id));
  if (
    ids.size !== sources.length ||
    new Set(sources.map((p) => p.source)).size !== sources.length
  )
    throw Error("Duplicate page ID or source");
  for (const p of sources) {
    if (
      !/^[a-z][a-z0-9-]*$/.test(p.id) ||
      [...Object.keys(sections), "review"].includes(p.id)
    )
      throw Error("Invalid page ID " + p.id);
    if (
      p.source.includes("..") ||
      p.source.includes(".local.") ||
      !(
        /^(docs|packages|apps)\/[a-zA-Z0-9/_-]+\.mdx?$/.test(p.source) ||
        p.source === "apps/web/public/openapi.json"
      ) ||
      /^docs\/(archive|plans|reviews|qa|releases|chatbot-evals)\//.test(
        p.source,
      )
    )
      throw Error("Check publication scope for " + p.source);
    if (groups.filter((g) => g === p.group).length !== 1)
      throw Error("Unreachable group " + p.group);
    if (!topics.some(([, targets]) => targets.includes(p.id)))
      throw Error("Missing review topic for " + p.id);
    for (const other of p.related)
      if (!ids.has(other)) throw Error("Unknown related page " + other);
  }
  for (const [, targets] of topics)
    for (const id of targets)
      if (!ids.has(id)) throw Error("Unknown review target " + id);
  for (const dir of ["guides", "developer", "maintainer"])
    for (const file of readdirSync("docs/" + dir)) {
      if (
        /\.mdx?$/.test(file) &&
        !sources.some((p) => p.source === "docs/" + dir + "/" + file)
      )
        throw Error("Unregistered article " + file);
    }
  for (const folder of readdirSync("apps/web/content/recipe-building")) {
    const file = "apps/web/content/recipe-building/" + folder + "/index.mdx";
    if (existsSync(file) && !sources.some((p) => p.source === file))
      throw Error("Missing recipe chapter " + file);
  }
}

export function slug(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]/gu, "")
    .replace(/ /g, "-");
}
export function headingIds(markdown) {
  const used = new Set();
  return [
    ...markdown
      .replace(/^```[^\n]*\n[\s\S]*?^```/gm, "")
      .matchAll(/^#{1,6} (.+)$/gm),
  ].map(([, text]) => {
    const base = slug(text);
    let id = base;
    for (let n = 1; used.has(id); n++) id = base + "-" + n;
    used.add(id);
    return id;
  });
}
export function resolveLink(source, url) {
  if (/^https?:|^mailto:/.test(url)) return url;
  if (url.startsWith("/")) {
    const chapter = sources.find(
      (p) => p.group === "Recipe builder" && url === "/recipe-building/" + p.id,
    );
    if (chapter) return "#" + chapter.id;
    if (url.startsWith("/recipe-building/") || url.startsWith("//"))
      throw Error(source + ": invalid route " + url);
    return "https://meadtools.com" + url;
  }
  const [file, anchor] = url.split("#");
  const target = file
    ? path.posix.join(path.posix.dirname(source), decodeURIComponent(file))
    : source;
  if (target.startsWith("../") || !existsSync(target))
    throw Error(source + ": missing target " + url);
  if (
    anchor &&
    /\.mdx?$/.test(target) &&
    !headingIds(readFileSync(target, "utf8")).includes(
      decodeURIComponent(anchor),
    )
  )
    throw Error(source + ": missing heading " + url);
  if (target === "docs/database/erd.html") return "erd.html";
  const article = sources.find((p) => p.source === target);
  if (article) return "#" + article.id + (anchor ? "/" + anchor : "");
  const type = statSync(target).isDirectory() ? "tree" : "blob";
  return (
    "https://github.com/ljreaux/MeadTools/" +
    type +
    `/${sourceRef}/` +
    target +
    (anchor ? "#" + anchor : "")
  );
}
