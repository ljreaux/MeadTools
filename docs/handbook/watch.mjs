import { watch } from "node:fs";
import { spawnSync } from "node:child_process";
import { sources } from "./catalog.mjs";

function build() {
  const { status } = spawnSync(
    process.execPath,
    ["docs/handbook/build.mjs", "--local"],
    { stdio: "inherit" },
  );
  console.log(
    status
      ? "Check the errors and save again."
      : "Refresh docs/handbook/index.html",
  );
}
let timer;
for (const folder of [
  "docs",
  "apps/web/content/recipe-building",
  "apps/web/public/assets",
  "packages/design-tokens",
  ...new Set(
    sources
      .filter((p) => p.source.startsWith("packages/"))
      .map((p) => p.source),
  ),
  "apps/web/public/openapi.json",
  "apps/web/public/delle_units_chart.png",
]) {
  watch(folder, { recursive: true }, (_, file) => {
    if (file && !/\.(mdx?|json|css|mjs|js|png|html)$/.test(file)) return;
    if (
      file &&
      /handbook[\\/](dist[\\/]|(?:index|review|audit|erd)\.html)/.test(file)
    )
      return;
    clearTimeout(timer);
    timer = setTimeout(build, 150);
  });
}
build();
