# Add or change an API route

API routes are Next.js Route Handlers under `apps/web/app/api/`. Request and response shapes are Zod schemas in `@meadtools/api-contract`. Those schemas validate requests at runtime, provide types for the mobile client and generate the public [API reference](https://meadtools.com/api).

## Anatomy of a route

`apps/web/app/api/brews/[brew_id]/entries/route.ts`, trimmed:

```ts
import { verifyUser } from "@/lib/userAccessFunctions";
import { createBrewEntryRequestBodySchema } from "@meadtools/api-contract/brews";

/**
 * Create brew entry
 * @description Adds a timeline entry to a brew. …
 * @pathParams BrewPathParams
 * @body CreateBrewEntryRequestBody
 * @response 201:CreateBrewEntryResponse
 * @add 401:AuthenticatedRouteErrorResponse
 * @add 409:BrewEntryConflictErrorResponse
 * @auth BearerAuth
 * @tag Brews
 * @openapi
 */
export async function POST(req: NextRequest, { params }) {
  const userOrResponse = await verifyUser(req);
  if (userOrResponse instanceof NextResponse) return userOrResponse;
  const userId = userOrResponse;

  const parsed = createBrewEntryRequestBodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "Invalid entry request" }, { status: 400 });

  const result = await createBrewEntryForApp(userId, (await params).brew_id, parsed.data);
  return NextResponse.json(result, { status: 201 });
}
```

Every authenticated route follows this pattern:

1. **Authenticate.** `verifyUser` returns the user ID or a ready-made 401 response. See [Authentication](sessions.md).
2. **Validate.** Parse the body or query with the contract schema. Return 400 on failure.
3. **Call `lib/`.** Keep Prisma queries and ownership checks in `apps/web/lib/db/` or `lib/<feature>/`, not in the handler. Check that the record belongs to `userId` there.
4. **Map errors.** Turn known domain errors into specific statuses (404, 409) and log anything else as a 500.

The JSDoc block is what the OpenAPI generator reads. `@body`, `@response` and `@pathParams` refer to the PascalCase aliases generated in the next section’s step 2.

## Steps

1. Add or update the schema in `packages/api-contract/src/zod/<area>.ts`, exported in camelCase with a `Schema` suffix, for example `createBrewEntryRequestBodySchema`.
2. Run `npm run contracts:generate`. It regenerates `src/contracts.ts` and `src/zod/openapi-aliases.ts`, which adds the PascalCase alias (`CreateBrewEntryRequestBody`) the JSDoc refers to. Never edit those two files by hand.
3. Add accepted and rejected examples to the matching file in `packages/api-contract/test/`, such as `brew-schemas.test.ts`.
4. Write the handler with the JSDoc block. Copy the format of a nearby route.
5. If mobile needs it, add a method to `packages/api-client/src/index.ts` that uses the same schema. See [API client](api-client.md).
6. Run `npm run openapi:generate` and read the diff of `apps/web/public/openapi.json`.
7. Run `npm run test:api-contract`. The parity test fails whenever the generated document changes. After reviewing the diff, update `baselineCanonicalSha256` in `packages/api-contract/test/openapi-parity.test.ts`.
8. Run `npm test --workspace @meadtools/web` and `npm run typecheck`.

Import schemas from the area subpath, such as `@meadtools/api-contract/brews` or `@meadtools/api-contract/inventory`. The root `@meadtools/api-contract/contracts` export holds the TypeScript types.

## Use the reply types in an app

Type server replies with the generated types. The website uses them as types only and doesn’t check replies while it runs:

```ts
import type { BrewsResponse } from "@meadtools/api-contract/contracts";

const { brews } = await fetchWithAuth<BrewsResponse>("/api/brews");
```

Don’t write a reply’s shape by hand in a hook or component. When a server reply changes, the shared type is what makes the type checker point at the code that needs updating.

If the type doesn’t match what the server sends, correct the schema. Mobile checks replies against these schemas, and installed apps can meet an older server, so add new reply fields as optional and don’t make existing ones stricter.

## Keep a route out of the public reference

Admin, cron, webhooks, chat, sign-in plumbing and account screens like credits and Premium are app-internal. List whole paths in `ignoreRoutes` in `apps/web/next.openapi.json`. To hide one method on a path that also has public methods, add `@ignore` to that handler’s JSDoc. Internal routes still use contract schemas for validation.

Mobile-only routes are excluded too. For example, `GET /api/recipes/{id}/pdf` returns a base64 PDF for the mobile print and share sheet.

## How generation works

`openapi:generate` runs `next-openapi-gen` over `apps/web/app/api` and `packages/api-contract/src/zod`, then `scripts/normalize-zod-openapi.mjs`. The normalizer keeps component names in PascalCase and adds path and query parameter metadata from `packages/api-contract/openapi-parameters.json`, which the generator doesn’t output in Zod mode. Add your parameters there if they don’t appear in the generated document.

The documented server prefix is `/api`, so `POST /brews/{brew_id}/entries` in the reference is `POST /api/brews/{brew_id}/entries`.

## Related

- [Shared schemas](shared-schemas.md) for stored recipe JSON
- [Brew entry retries](brew-entry-idempotency.md) for routes that offline clients call
- [Inventory and equipment](inventory-equipment.md) for stock deductions triggered by brew entries
