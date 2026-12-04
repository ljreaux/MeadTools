import { readFile, writeFile } from "node:fs/promises";
import { updateAccountInfoRequestBodySchema } from "../packages/api-contract/src/zod/auth.ts";
import {
  createBrewEntryBatchRequestBodySchema, brewContainerChangeSchema, updateBrewRequestBodySchema,
  brewBottlingSelectionSchema, brewInventorySelectionSchema, brewInventoryOutcomeSchema, brewInventoryErrorResponseSchema,
} from "../packages/api-contract/src/zod/brews.ts";
import { recipeDataV2ResponseSchema, volumeUnitSchema } from "../packages/api-contract/src/zod/foundation.ts";
import * as inventorySchemas from "../packages/api-contract/src/zod/inventory.ts";
import * as brewImageSchemas from "../packages/api-contract/src/zod/brew-images.ts";
import * as bjcpSchemas from "../packages/api-contract/src/zod/bjcp.ts";
import * as equipmentSchemas from "../packages/api-contract/src/zod/equipment.ts";

const documentUrl = new URL("../apps/web/public/openapi.json", import.meta.url);
const aliasesUrl = new URL(
  "../packages/api-contract/src/zod/openapi-aliases.ts",
  import.meta.url
);
const parametersUrl = new URL(
  "../packages/api-contract/openapi-parameters.json",
  import.meta.url
);
const document = JSON.parse(await readFile(documentUrl, "utf8"));
const aliasesSource = await readFile(aliasesUrl, "utf8");
const operationParameters = JSON.parse(await readFile(parametersUrl, "utf8"));
const schemaToPublicName = new Map(
  Array.from(
    aliasesSource.matchAll(/^export const (\w+) = (\w+Schema);$/gm),
    (match) => [match[2], match[1]]
  )
);
const schemas = document.components?.schemas ?? {};

// The resolver emits the imported recipe name for inline request and response
// fields. Point those fields to the published component generated below.
schemaToPublicName.set("recipeDataV2Schema", "RecipeDataV2Response");

function rewriteReferences(value) {
  if (Array.isArray(value)) return value.map(rewriteReferences);
  if (!value || typeof value !== "object") return value;

  const rewritten = {};
  for (const [key, child] of Object.entries(value)) {
    if (
      key === "$ref" &&
      typeof child === "string" &&
      child.startsWith("#/components/schemas/")
    ) {
      const name = child.slice("#/components/schemas/".length);
      const publicName = schemaToPublicName.get(name);
      rewritten[key] = publicName
        ? `#/components/schemas/${publicName}`
        : child;
    } else {
      rewritten[key] = rewriteReferences(child);
    }
  }
  return rewritten;
}

for (const [schemaName, publicName] of schemaToPublicName) {
  if (schemas[schemaName]) {
    schemas[publicName] = rewriteReferences(schemas[schemaName]);
  }
}
// The static generator cannot resolve imported shared quantity schemas. Use
// their actual runtime definitions rather than emitting dangling/object refs.
schemas.BrewContainerChange = brewContainerChangeSchema.toJSONSchema({ target: "openapi-3.0", io: "input" });
if (schemas.UpdateBrewRequestBody?.properties?.stage_change_datetime) schemas.UpdateBrewRequestBody.properties.stage_change_datetime = updateBrewRequestBodySchema.shape.stage_change_datetime.unwrap().toJSONSchema({ target: "openapi-3.0", io: "input" });
schemas.CreateBrewEntryBatchRequestBody=createBrewEntryBatchRequestBodySchema.toJSONSchema({target:"openapi-3.0",io:"input"});
schemas.BrewInventorySelection = brewInventorySelectionSchema.toJSONSchema({ target: "openapi-3.0", io: "input" });
schemas.BrewInventoryOutcome = brewInventoryOutcomeSchema.toJSONSchema({ target: "openapi-3.0" });
schemas.BrewInventoryErrorResponse = brewInventoryErrorResponseSchema.toJSONSchema({ target: "openapi-3.0" });
schemas.BrewBottlingSelection = brewBottlingSelectionSchema.toJSONSchema({ target: "openapi-3.0", io: "input" });
schemas.RecipeDataV2Response = recipeDataV2ResponseSchema.toJSONSchema({ target: "openapi-3.0", io: "input" });
schemas.VolumeUnit = volumeUnitSchema.toJSONSchema({ target: "openapi-3.0", io: "input" });
schemas.UpdateAccountInfoRequestBody = updateAccountInfoRequestBodySchema.toJSONSchema({ target: "openapi-3.0", io: "input" });
for (const [name, schema] of Object.entries({ ...equipmentSchemas, ...inventorySchemas, ...brewImageSchemas, ...bjcpSchemas })) {
  const publicName = schemaToPublicName.get(name);
  if (publicName) schemas[publicName] = schema.toJSONSchema({ target: "openapi-3.0", io: name.includes("RequestBody") ? "input" : "output" });
}
const rewrittenDocument = rewriteReferences(document);
// DELETE remains compatible with existing clients that send no request body.
const deleteBrewEntry = rewrittenDocument.paths?.["/brews/{brew_id}/entries/{entry_id}"]?.delete;
if (deleteBrewEntry) deleteBrewEntry.requestBody = {
  required: false,
  content: { "application/json": { schema: { $ref: "#/components/schemas/DeleteBrewEntryRequestBody" } } },
};
const tiltBody = rewrittenDocument.paths?.["/hydrometer/tilt"]?.post?.requestBody;
if (tiltBody) {
  tiltBody.required = true;
  tiltBody.content["application/x-www-form-urlencoded"] = tiltBody.content["application/json"];
}
const rewrittenSchemas = rewrittenDocument.components?.schemas ?? {};
const referenced = new Set();

function collectReferences(value) {
  if (Array.isArray(value)) {
    value.forEach(collectReferences);
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (
      key === "$ref" &&
      typeof child === "string" &&
      child.startsWith("#/components/schemas/")
    ) {
      const name = child.slice("#/components/schemas/".length);
      if (!referenced.has(name)) {
        referenced.add(name);
        collectReferences(rewrittenSchemas[name]);
      }
    } else if (key !== "schemas") {
      collectReferences(child);
    }
  }
}

collectReferences(rewrittenDocument.paths);
for (const name of Array.from(referenced)) {
  collectReferences(rewrittenSchemas[name]);
}
rewrittenDocument.components.schemas = Object.fromEntries(
  Object.entries(rewrittenSchemas).filter(([name]) => referenced.has(name))
);
for (const [path, pathItem] of Object.entries(rewrittenDocument.paths)) {
  for (const [method, operation] of Object.entries(pathItem)) {
    const parameters = operationParameters[`${method.toUpperCase()} ${path}`];
    if (parameters) operation.parameters = parameters;
  }
}

await writeFile(documentUrl, `${JSON.stringify(rewrittenDocument, null, 2)}\n`);
