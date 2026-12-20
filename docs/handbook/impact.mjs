import { execFileSync } from "node:child_process";
import { sources, topics } from "./catalog.mjs";

export function classify(changes) {
  const remaining = new Set(changes);
  const areas = [];
  for (const [name, ids, pattern] of topics) {
    const pages = sources.filter((p) => ids.includes(p.id));
    const files = changes.filter(
      (f) => pattern.test(f) || pages.some((p) => p.source === f),
    );
    if (!files.length) continue;
    for (const f of files) remaining.delete(f);
    areas.push({
      name,
      ids,
      files,
      updated: pages.filter((p) => changes.includes(p.source)).map((p) => p.id),
    });
  }
  if (remaining.size)
    areas.push({
      name: "Other changes — inspect for missing guides",
      ids: [],
      files: [...remaining],
      updated: [],
    });
  return { areas, unmatched: remaining.size };
}

export function compare(
  baseRef,
  headRef = "HEAD",
  { requireCheckout = false } = {},
) {
  const git = (...args) =>
    execFileSync("git", args, {
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
    });
  const resolve = (ref) =>
    git("rev-parse", "--verify", "--end-of-options", ref + "^{commit}").trim();
  const base = resolve(baseRef);
  const head = resolve(headRef);
  if (requireCheckout && head !== resolve("HEAD"))
    throw Error("Run the local review from the requested candidate commit.");
  const changes = git(
    "diff",
    "--no-renames",
    "--name-only",
    "-z",
    base,
    head,
    "--",
  )
    .split("\0")
    .filter(Boolean);
  return { base, head, ...classify(changes) };
}
