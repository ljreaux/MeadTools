# Recipe data schemas

Recipes are stored as JSON, not spread across tables. `@meadtools/schemas` defines that JSON with Zod. The web API, mobile, the recipe builder and MCP all validate against it.

## What’s defined

- `recipeDataV2Schema` is a complete recipe: units, ingredient lines, additives, notes, stabilizer settings, loss adjustment and the nested nutrient data.
- `nutrientDataV2Schema` is the nutrient calculator state: inputs, selected yeast and nutrients, settings and adjustments.
- Smaller schemas for units, ingredient lines, additives, notes and nutrient schedules are exported for reuse.

Types are inferred from the schemas (`z.infer`) and exported alongside them, so there’s no separate type definition to keep in sync.

## Using them

Validate any recipe JSON that crosses a boundary: an API request body, a draft from chat or MCP, data read from local storage.

```ts
import { recipeDataV2Schema } from "@meadtools/schemas";

const result = recipeDataV2Schema.safeParse(body.dataV2);
if (!result.success) return NextResponse.json({ error: "Invalid recipe" }, { status: 400 });
```

Route handlers that predate the package call `isRecipeData`, which delegates to the same schema.

Unknown properties are allowed and parsing removes them from the output. If you need to keep the caller’s original object, use the schema as a check and keep the original rather than replacing it with `result.data`.

## These are not database types

The schemas describe the recipe JSON column and what goes over the wire. They are not Prisma models. Clients must never import Prisma types or assume a database column is an API field. Database rows are turned into API responses in `apps/web/lib/`.

## Changing the format

Every recipe and nutrient object has `version: 2`. Adding an optional field is fine within version 2. A change that would reject existing stored recipes needs a new version with its own schema and a migration for stored data. Don’t loosen the v2 schema to accept both.

Run `npm run test:schemas` after changing a schema, and `npm run test:core` if calculations read the new field.
