import { compare } from "./impact.mjs";
import { sources } from "./catalog.mjs";
const [base, head] = process.argv.slice(2);
if (!base || !head) throw Error("Both comparison commits are required");
const report = compare(base, head);
console.log("## Documentation review\n");
console.log(
  `Compared \`${report.base}..${report.head}\`. Check suggestions against behavior. An edited page still needs review.\n`,
);
for (const area of report.areas) {
  console.log("### " + area.name + "\n");
  for (const id of area.ids) {
    const { source } = sources.find((p) => p.id === id);
    console.log(
      `- [${source}](https://github.com/ljreaux/MeadTools/blob/${report.head}/${source})${area.updated.includes(id) ? " · changed" : ""}`,
    );
  }
  console.log("\nChanged paths\n");
  for (const file of area.files) console.log("    " + JSON.stringify(file));
  console.log("");
}
