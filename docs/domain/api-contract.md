# Shared API contract

BJCP classification (#620) adds public `/bjcp/catalog`, `/bjcp/styles`,
`/bjcp/classify`, and the anonymous `/bjcp/chat/sessions`,
`/bjcp/chat/sessions/current`, `/bjcp/chat/turns` operations. Classifications
accept edition 2026 only. Runtime schemas reuse `@meadtools/bjcp-domain`;
legacy `/bjcp-ingredients` retains every 2015 field and adds optional nullable
`category2026`. The new namespace is an approved historical-parity exclusion;
existing endpoint documentation is unchanged. See the
[BJCP service contract](../bjcp-classification.md) for session lifecycle,
bounded spending, origin controls and quota responses. Anonymous sessions allow
an initial description plus two follow-ups; session and turn responses report
`remainingTurns` between 0 and 3. Classification facts also accept optional
`polish.intended` (default false) for explicitly stated Polish-mead intent.
Session creation accepts no request payload. An empty transport stream is valid
and must behave like an absent body; any nonempty bytes, including `{}` or
whitespace, remain invalid. Reading an unfinished stream has a bounded deadline.

Ingredient costing (#513) adds authenticated `PUT /account/inventory/currency`,
`GET`/`POST /brews/{brew_id}/costs` and `GET`/`PATCH /recipes/{id}/costs`.
Stock creation and receipts accept an optional price: the total paid (tax and
shipping included) for a stated package quantity in the single account
currency. It updates a moving weighted-average unit cost; an unpriced receipt
makes the average unknown, and `set_unit_cost` values current stock
explicitly. Uses and counts never change the average. Brew uses snapshot the
average when deducted; corrections re-snapshot, and only the explicit
`recalculate` action rewrites unchanged snapshots. Recipe estimates never
deduct stock. Missing prices are never zero: unpriced, unmatched, ambiguous,
incompatible-unit or mixed-currency lines make totals incomplete, unless the
owner excludes it. `PATCH /account/inventory/cost-exclusions` excludes an
ingredient everywhere (for example tap water), matched by exact normalized line
name or catalog identity, never by stock item. The brew `exclude_use` action
excludes one recorded use in that brew only (for example reused bottles).
Excluded lines are reported as `excluded` with an `exclusion` of `ingredient`
or `use`, and are never costed, even when priced. Both apply when costs are
read, so they also cover earlier uses; undoing one restores saved snapshots. Stock items
carry a private `cost`, and history returns the latest 50 price events. With
`public=true`, cost reads return only the owner's opt-in totals for a publicly
readable record; lines, stock, prices and history are never public.

Finished-mead inventory adds authenticated `GET`/`POST`
`/account/inventory/meads` and `GET`/`PATCH`
`/account/inventory/meads/{mead_id}`. Entries are user-defined groups containing
whole bottle counts by capacity; no brew or lot is required. Reads retain owned
access after premium expiry. Premium mutations use operation UUIDs and an expected
entry revision; receipts add existing/new sizes, manual use deducts bottles,
corrections replace a size's on-hand count, details edit name/notes, and archive
retains counts/history. History returns the latest 100 quantity changes across
sizes. Existing consumables endpoints and spreadsheet transfers remain scoped to
consumables; they cannot alter finished bottle records. These finished-mead paths are approved exclusions from historical endpoint parity.

Inventory organization adds authenticated `GET`/`PATCH`
`/account/inventory/organization` and `GET`/`PATCH`
`/account/inventory/storage/{stock_id}` for custom labels, nested locations,
reviewed allocations and retained movement history. Quantity mutations accept an
optional manual-use storage source; automatic use draws unlocated stock first.
The private organization response also reports changed bottling sources.

Bottling adds an optional top-level `bottling` selection to entry create, patch
and delete requests. It contains an operation UUID, an expected production
revision, `sync` or `reconcile` mode, explicit on-hand confirmation and output
splits by bottle-row UUID. A target references an existing owned mead entry or a
new client-generated entry UUID/name. Storage positions apply only to newly
added output. Packaging data's bottle rows use stable `id` UUIDs, whole counts
and `sizeLiters` with six-place precision; closure rows also retain optional
UUIDs. Older untracked JSON and index-based deduction keys stay readable.
The addition-only batch endpoint remains scoped to supply deductions.

A reviewed premium operation records packaging, supply deductions, measured
volume/ABV history, finished-output differences, storage and quantity audit
atomically. Private selections never enter public timeline JSON. Owned brew
inventory context retains production revisions after expiry; source changes
require reconciliation instead of replaying output. Reconciliation links
reviewed existing counts without receiving bottles. Reconciliation rebases produced
counts independently of the remaining balance so later uses stay reflected. `PATCH`
`/account/inventory/bottlings/{bottling_id}` acknowledges an owned removed source
only with its reviewed revision and explicit physical-count confirmation. It
preserves counts, allocations and provenance. Finished-mead quantity history
includes an optional retained source reference and removal state. These approved
entry descriptions, private endpoints and new component schemas are reviewed
alongside the generated OpenAPI baseline; historical endpoint parity still
checks all other route documentation.

`@meadtools/api-contract` owns the stable runtime request and response schemas
used by MeadTools, the OpenAPI generator, and external TypeScript consumers.
Zod schemas are the source of truth. Public TypeScript contracts are inferred
from them.

For the implemented hosted-chatbot product, access, persistence, billing, and
operations architecture, see
[Hosted chatbot architecture](../hosted-chatbot-architecture.md). This document
defines the contract process and endpoint compatibility, not chatbot behavior.

The hosted orchestration comparison originally added a server-controlled setting.
The selected model-led loop is now the only implementation; guided orchestration
and `CHATBOT_ORCHESTRATION` have been removed. This does not add client request
fields or change chat response shapes, statuses or confirmation contracts.
Contract/OpenAPI generation and API-contract checks verify the route wiring.

## Public reference scope

The Mobile recipe print and share flow uses the owner-only
`GET /api/recipes/{id}/pdf?locale=en|de` route. It renders the saved recipe with
the web report layout and returns a filename and base64 PDF for native file
handling, including for privately saved recipes. The route is excluded from the
public reference because the base64 transport serves the Mobile app.

The public API reference loads `apps/web/public/openapi.json`.
`apps/web/next.openapi.json` excludes staff administration, scheduled jobs,
payment-provider webhooks, browser sign-in plumbing, hosted chat UI routes, and
account screens for credits, Premium, MCP credential management, and
release-email preferences. The signed release-email unsubscribe action is also
excluded. Equipment and inventory operations remain documented for integrations.

Review each new route or HTTP method for intended external use. Add excluded
paths to `ignoreRoutes` in `apps/web/next.openapi.json`. For shared paths,
use `@ignore` on the specific handler so supported operations such as catalog
reads and recipe creation still appear. Keep runtime contracts for excluded
operations. The OpenAPI normalizer prunes unused schemas, and the contract tests
verify that every local reference resolves.

Tilt telemetry requires a hydrometer token in the query string and accepts both
`application/json` and `application/x-www-form-urlencoded` request bodies.

`PATCH /auth/account-info` accepts only `email`, `password`,
`public_username`, and `show_google_avatar`. Malformed requests and updates
containing other fields return HTTP 400 before any changes are saved.

Sign in with Apple (#659) adds `POST /auth/apple` for the iOS app. It takes
Apple's identity token, the raw nonce (the app gives Apple its SHA-256 in hex)
and Apple's one-time authorization code, and returns the same tokens as
`POST /auth/verify-token`. The server checks Apple's signature, issuer,
audience (`APPLE_CLIENT_IDS`, default `com.meadtools.mobile`), expiry and
nonce. It signs in the account linked to that Apple ID, or links an account
with the same verified email; with no match it answers 404 with the address,
and creates the account (private relay addresses included) only with
`createAccount: true`, sent after the person agrees in the app. 409 means the
matching account is already linked to another Apple ID; 400 covers a bad body
or an Apple token with no email. On sign-in the server trades the code for an
Apple refresh token and keeps it encrypted in `apple_accounts`, so account
deletion can revoke it (#669); a failed exchange is logged and retried at the
next sign-in. The path is listed as an approved addition in the historical
parity test.

Mobile account creation (#668) adds the new account's `id` to
`RegisterSuccessResponse`, so the app can start its session straight away, and
optional `createAccount` to `VerifyTokenRequestBody`. Without it, or with
`false`, `POST /auth/verify-token` still answers 404 when no account uses the
verified Google address. With `true`, the server creates that account as the
web's Google sign-in does (Google account id and picture stored, picture
hidden until chosen) and returns the usual tokens; an existing account just
signs in. Mobile sends it only after the person agrees in the app. Both routes'
statuses and descriptions are unchanged, so only the reviewed document hash
moves.

Self-service account deletion (#669) adds two routes. `GET /account/deletion`
returns what deleting the signed-in account removes or ends (Premium time, a
Stripe subscription that will be canceled, chat credits, a Ko-fi link, the
public recipe count) and whether the account may delete itself (admins may
not). `POST /account/deletion` takes optional `keepPublicRecipes` and answers
202 after emailing a one-time link (30 minutes, single use, invalidated by a
password change; only its hash is stored); 403 is an admin account and 429 a
second request within a minute. `POST /account/deletion/confirm` takes the
link's token, needs no sign-in, and deletes the account: 400 for an invalid,
used or expired link, 409 when Stripe can't cancel the subscription (nothing is
deleted and the link stays usable). A deleted account's row stays as an
anonymized stub with `deleted_at` set, and every route that checks a bearer
token or web session now answers 401 for it, as for a deactivated account.
Both paths are listed as approved additions in the historical parity test.

## OpenAPI compatibility

Before the Zod migration, `apps/web/public/openapi.json` was regenerated with
`next-openapi-gen` and captured as the endpoint compatibility baseline.

- Paths: 67
- Canonical endpoint-path SHA-256:
  `17093a3520993176a4f681b74166fe4c1a5d839508afbf0f4ba2c0c73c1d1fb8`
- Reviewed Zod document SHA-256:
  `dfb7f887be5ebb8050dd761c6274668741026ef40b94b21f487a696dad197c42`

The path parity test verifies that the pre-migration routes retained in the
public spec preserve their methods, parameters, descriptions, response
statuses, and component references, apart from reviewed changes.
Zod now generates the component schemas, including explicit required and
nullable semantics, so the full document has a separately reviewed baseline.
The canonical hashes sort object keys; array order and all values remain
significant.

The native API readiness update intentionally adds `client_entry_id` to
`CreateBrewEntryRequestBody` and HTTP 409 documentation to the create-entry
operation. The nutrient-preset update intentionally adds the
`/nutrient-presets` endpoint. The endpoint parity test removes these approved
additions before comparing against the pre-migration paths hash, proving all
earlier endpoint documentation remains unchanged.

The Mobile calculators update (#568) gives `GET /nutrient-presets` real
`NutrientPresetListResponse` and `NutrientPresetFetchErrorResponse` schemas
(previously empty) so the typed client can validate the list. The endpoint and
its documented statuses are unchanged; only the reviewed document hash moves.

The Mobile brew settings update (#578) documents optional `batch_number` (a
positive integer, or `null` to clear it) and `start_date` (an ISO date-time) on
`UpdateBrewRequestBody`. `PATCH /brews/{brew_id}` already accepted and
validated both for the web brew page; the route and its statuses are
unchanged, so only the reviewed document hash moves.

The Mobile offline stage-change update (#520) adds optional `expected_stage`
to `CreateBrewEntryRequestBody` and `BrewStageConflictErrorResponse` to the
create-entry 409 union. A `STAGE_CHANGE` sent with `client_entry_id` is
stored under that UUID at its `datetime`, so a retry returns the brew without
moving it again. With `expected_stage`, the server locks the brew and returns
409 `STAGE_CONFLICT` with the current stage, changing nothing, when the brew
has moved on. Callers that omit both fields keep the previous behavior, and the
batch endpoint does not accept the field. The path-parity test already
normalizes the create-entry description and 409 response.

The mobile brew overview update makes recipe snapshot metadata optional so
legacy snapshots can still be read, while consumers validate `dataV2` before
calculating targets. Authenticated `GET /brews/{brew_id}` now returns the
documented `Brew not found` error with HTTP 404 for an unavailable brew.

The direct-brew update permits creating a brew from an owned or currently public
recipe and adds an explicit snapshot refresh to brew metadata updates. Snapshot responses retain
source attribution and prior snapshots. The parity test normalizes the approved
brew route descriptions and status additions before checking older paths.

The persistent-chat update intentionally adds `/chat/conversations` and
`/chat/conversations/{conversationId}`. The same path-parity check removes
these private authenticated endpoints before comparing earlier API paths.

The credit-accounting update intentionally adds `/account/credits`,
`/account/credits/checkout`, `/account/credits/history`, and `/webhooks/stripe`.
The same check removes these endpoints while preserving the documented behavior
of every earlier path. It also adds the documented `402` insufficient-credit
response to the private `/chat/recipe` endpoint.

The monthly-release update adds authenticated `GET` and `PATCH`
`/account/release-emails` endpoints for one default-off product-update email
choice. The response also says whether the user has answered the one-time
prompt. The path-parity test removes this approved addition before comparing
the earlier route set.

The unsubscribe follow-up adds unauthenticated `POST`
`/release-emails/unsubscribe` with a signed account token. A GET of
the linked page never changes consent, so email link scanners cannot opt users
out accidentally. The parity test removes this approved path as well.

The automated product-update follow-up adds the internal cron-authenticated
`GET /cron/product-updates` endpoint. It returns aggregate batch counts without
recipient details. Cron routes are deliberately excluded from public OpenAPI
by `apps/web/next.openapi.json`.

The chat-beta access update intentionally adds `/chat/access` and the
admin-only `/admin/chat-access` access and credit-grant endpoints. The same
check removes these private endpoints while preserving the documented behavior
of every earlier route.

The payment-recovery update intentionally adds the admin-only
`/admin/chat-access/payment-recoveries` read and resolution endpoints. They
record and resolve refunds or disputes after verified provider webhooks; the
same path-parity check removes them before comparing the earlier route set.
For Stripe disputes, each recovery response also includes a server-derived
Stripe Dashboard URL so an administrator can review or resolve the case before
recording the corresponding credit decision in MeadTools.

The chat-operations update intentionally adds the admin-only
`/admin/chat/usage` reporting endpoint. It returns aggregate operational and
per-user cost data from immutable usage and credit-ledger records; it does not
return chat transcripts or provider prompt payloads. The same path-parity check
removes this endpoint while preserving the documented behavior of every earlier
route.

The optional loss update adds estimated post-transfer primary volume,
primary loss volume and percentage, secondary loss volume and percentage, and
estimated bottling volume to the derived recipe response's volume object.
Existing recipe inputs may omit `lossAdjustment`, which preserves all prior
calculation results. Secondary loss is an optional, default-off manual
percentage and affects only bottling yield. The reviewed OpenAPI diff adds
these required derived-volume fields.

The premium groundwork adds authenticated `GET /account/premium` and Ko-fi
account-link `POST` routes, plus `POST /webhooks/kofi` for verified recurring
payment receipts. Local premium testing also adds authenticated Stripe
subscription Checkout and Billing Portal `POST` routes and processes signed
subscription events on the existing Stripe webhook route. New subscription
Checkout remains behind `PREMIUM_SUBSCRIPTIONS_ENABLED`, which is unset in
production. Remote MCP access remains disabled until its launch gates are
complete. The path-parity test removes these additions before comparing the
pre-Zod endpoint baseline.

The MCP follow-up adds authenticated `GET` and `POST`
`/account/premium/mcp/tokens` and `DELETE`
`/account/premium/mcp/tokens/{id}` for account-owned connection credentials.
The generated OpenAPI document includes only these account API routes; the
Streamable HTTP `/mcp` resource and OAuth discovery/authorization endpoints
live outside `app/api` and follow their respective protocols. The parity test
removes the new account paths before comparing the earlier endpoint baseline.

The premium/MCP lifecycle follow-up documents the existing explicit HTTP 500
responses on Ko-fi linking/claiming and webhooks, MCP connection listing/creation,
and Stripe subscription Checkout/Portal routes. Recovery administration also
supports premium invoices: its existing `packId` identifies these sources as
`premium:<invoice_id>`, with the included allowance in `packCredits`. Response
shapes remain unchanged. The regenerated OpenAPI baseline includes only those
additional error statuses.

Chat contract ownership is split by concern: `zod/chat.ts` owns private thread,
transcript, context, and conversation schemas; `zod/credits.ts` owns wallet,
activity, Checkout, and webhook receipts; and `zod/admin.ts` owns rollout,
grant, recovery, and usage-report schemas. The streaming `/chat/recipe` route
uses the TanStack chat transport plus the documented insufficient-credit `402`
response; its durable thread state is loaded through the conversation routes.

Credit activity operation IDs accept canonical PostgreSQL UUID strings,
including the deterministic hash-derived IDs used for Stripe and Ko-fi Premium
allowances. These existing IDs do not require RFC UUID version/variant bits.
Wallet responses and pagination cursors use the same validation, preserving
ledger identity and grant idempotency without rewriting historical entries.

Credit activity includes optional nullable `grantSource` (`premium` or `beta`).
The server derives Premium allowances from existing Stripe/Ko-fi grant metadata;
legacy grants without a recognized Premium source retain the beta category.
Non-grant activity returns null. The optional field preserves compatibility
with earlier responses and does not expose ledger metadata or provider IDs.

Run:

```sh
npm run contracts:generate
npm run openapi:generate
npm run test:api-contract
```

Any mismatch must be reviewed as an API documentation change before updating
the baseline.

## Generator inputs

The inventory brew-entry integration adds optional `inventory` selections to
POST/PATCH and an optional DELETE body on brew entries. Deduct mode requires a
stable operation UUID and stock UUID; corrections/removal include the prior
deducted stock quantity. Existing untracked requests remain valid, and mutation
responses add an optional inventory outcome beside the existing result. No stock
identities are added to public brew entry data. The three entry operations now
document typed 400/403/404/409 failures, including stock shortages and stale
deductions. The path parity check normalizes these reviewed entry changes before
comparing the earlier routes. DELETE's optional body is restored by the OpenAPI
normalizer because the generator omits DELETE bodies. Imported inventory quantity
definitions are rendered from the runtime Zod schemas so unit enums and numeric
limits cannot degrade into unresolved references or generic object schemas.

Equipment management adds authenticated `GET`/`POST /account/equipment` and
`PATCH /account/equipment/{equipment_id}`. Reads include `can_manage`, retained
equipment and ongoing owned brew choices. Mutations require premium and a stable
operation UUID. PATCH discriminates `edit`, `assign` and `archive`; assignment
includes the expected prior brew and an explicit reassignment choice. Conflicts
return typed 409 errors, foreign records return 404, and expired accounts retain
read-only access. The normalizer renders these schemas from runtime Zod to keep
shared equipment capacity units and request defaults intact. The path-parity
check excludes only these approved new paths; older endpoint docs are unchanged.

Ingredient and packaging stock management adds authenticated `GET`/`POST /account/inventory`
and `GET`/`PATCH /account/inventory/{stock_id}`. Overview returns `can_manage`
and owned nonarchived stock. The category enum includes `packaging`; packaging
accepts only whole `units` counts, never volume-to-bottle conversion. Item reads include up to 100 recent adjustments
and `has_more`; retained archived history remains readable. Premium mutations
use stable operation UUIDs. Balance changes require `expected_balance`; PATCH
chooses receipt, manual use, absolute correction or archival. Typed 400/403/404/
409 failures preserve the existing inventory error codes. Runtime normalization
retains shared unit enums and quantity limits, and path parity excludes these
approved additions while preserving earlier endpoint documentation.

The OpenAPI generator uses Zod schema mode. It scans:

- `apps/web/app/api` for Route Handlers and their OpenAPI annotations.
- `packages/api-contract/src/zod` for runtime schemas.

`scripts/normalize-zod-openapi.mjs` then preserves the established PascalCase
component names and restores the generator's reviewed operation-parameter
metadata from `packages/api-contract/openapi-parameters.json`. This compatibility
step is necessary because the current Zod mode does not emit those annotated
path and query parameters.

## Adding or changing a contract

1. Decide whether each new operation belongs in the public reference. Use a
   nearby route as the formatting example for the OpenAPI summary, description,
   tags, and auth, parameter, and response annotations. Keep PascalCase
   component names and follow the existing parameter metadata format.
2. Add or update the named `*Schema` export in
   `packages/api-contract/src/zod`.
3. Run `npm run contracts:generate` to regenerate inferred public types and
   OpenAPI aliases.
4. Add schema acceptance and rejection tests.
5. Run `npm run openapi:generate` and review the diff. Check that published
   operations match the handler and excluded methods are absent.
6. Run `npm test` and workspace typechecks.

Do not edit `src/contracts.ts` or `src/zod/openapi-aliases.ts` by hand; both are
generated. The package's domain subpaths export the runtime schemas directly,
while `@meadtools/api-contract/contracts` retains the existing TypeScript type
surface for consumers.

The private-MCP authorization groundwork adds optional boolean `accountRead`
to personal-token creation (omission means false), and reports it on credential
listing and creation responses. This is a permission disclosure, not an
account-data REST API. Existing credentials default to seven-tool access; only
an explicit new grant enables the private-read capability. The reviewed
OpenAPI diff is limited to these MCP credential schema properties.

The RAPT Brew Stream compatibility update adds optional query-token authentication
to `/hydrometer/rapt-pill/cloud` and accepts nested telemetry envelopes alongside
legacy flat payloads. Its 400 response also covers invalid payloads. The parity
test normalizes these approved route changes before comparing earlier paths.

### Live answer previews

The chat SSE transport now also emits the optional custom event `recipe.answer`.
Its shared `@meadtools/chat-domain` schema accepts `{type:"answer_delta",delta}`
and `{type:"answer_reset"}`. These are transient display updates, not persisted
messages or permission to save a draft. A reset discards an intermediate tool-step
preamble. `recipe.turn` and the final TanStack text message remain authoritative
and are emitted after persistence/accounting. Clients may ignore preview events.
Errors, cancellation or the next turn discard previews. Existing request/response
schemas, statuses, durable messages and confirmation contracts are unchanged.

The existing `recipe.tool` SSE events may also include optional `detail`, validated
by `chatToolProgressDetailSchema`. This allowlisted object contains a bounded
subject, item count, cached-result flag, safe issue category, optional HTTP status
or missing-field categories. It never contains raw arguments, record IDs, source
bodies or exception messages. Old clients can ignore it. These details describe
a tool step, not a terminal request failure or permission to mutate records.

The inventory component follow-up adds premium-only
`POST /brews/{brew_id}/entries/batch`, which atomically saves reviewed additions
and all stock uses. The operation and each entry have stable IDs for retries.
The `items` inventory mode identifies each nutrient/packaging line and includes
all previous deduction snapshots for optimistic concurrency checks. Private brew
inventory context includes line keys/names and tracked entry IDs. Stock PATCH
also supports a `details` action for names, notes and optional catalog links;
quantities and units remain unchanged. These additions are included in generated
contracts and OpenAPI, with the batch path excluded from legacy path parity.

Inventory spreadsheet transfers add `POST /account/inventory/transfer` with
`inspect`, `import` and `export` actions. Inspection accepts bounded base64 XLSX
or UTF-8 CSV and returns literal sheet rows for mapping. Import accepts reviewed
normalized stock rows with a stable operation ID; explicit updates use owned
stock IDs and expected snapshots, while new rows retain separate lots. Inspection
and import require premium; owner-scoped export/template download does not.
Responses include sheet data, a base64 file or import counts. Row failures identify
the source row; file limits use HTTP 413. The route is excluded from historical
path parity and documented using runtime schemas and generated contracts.

The same route now accepts `export_collection` (optional `template`) and
`import_collection` (`operation_id`, `collection`). Version 1 collections contain
consumables, finished-mead groups and bottle rows, categories, hierarchical
locations, label assignments and per-stock storage positions. Portable keys
connect workbook rows; they never select records to update. Imports create new
stock and receipt/movement history in one account-serialized, replay-safe
transaction, reuse matching owned category names and sibling locations, and do
not replay brewing/bottling events or restore source links. Existing stock and
public brew JSON are untouched. The workbook is a current active-stock snapshot,
not an archive of histories or equipment. Export/template access survives expiry;
inspection and import require premium. Existing consumables actions and file
formats remain unchanged. Shared validation checks references, cycles, duplicate
keys/capacities/positions, bottle display metadata, whole counts and allocation
totals; bounded XLSX parsing still rejects formulas and external links.

Stock history includes an optional revision-bound reconciliation review for
flagged stock owned by a premium account. PATCH `/account/inventory/{stock_id}`
accepts `action: reconcile`, the reviewed revision, an absolute physical quantity
and optional note. Confirmation clears the flag and rebases compatible retained
brew uses without replaying past deductions. Missing or incompatible lines close
without returning stock. Changed stock or brew data returns `STALE_STOCK` (409);
normal ownership, premium and operation replay rules apply.

Brew photos add `GET`/`POST /brews/{brew_id}/images` and
`GET`/`PATCH`/`DELETE /brews/{brew_id}/images/{image_id}`. GET defaults to
account authentication; explicit `public=true` uses the current public-brew,
public-recipe and active-owner checks. Upload accepts bounded base64 JPEG,
PNG or WebP and a stable operation UUID. Optional `entry_id` targets an owned
visible entry; omission creates a hidden NOTE entry for a direct brew photo.
Image metadata includes entry identity, title, date and hidden status. Entry
deletion hides linked photos and queues cleanup. Typed size/quota/concurrency
errors. Read access returns a 60-second private URL; captions and removal remain
available to active owners after premium expiry. Internal scheduled cleanup is
excluded from public OpenAPI. Runtime normalization preserves image schemas'
strictness, formats and byte limits. Only the two new paths are excluded from
historical path parity; existing endpoints remain unchanged.


Finished bottle sizes retain optional `display_size: {value, unit}` on create
and receipt (mL, L, fl_oz or gal), alongside canonical `size_liters`. New input
must describe the same capacity; established calculator presets retain their
nominal labels. Count corrections and use cannot relabel bottle sizes. A
receipt into an existing capacity retains that stock row's first display size.
Finished-mead overview/history, organization stock, and private bottling outputs
return nullable display_size; null denotes older records whose entered units
were not retained. Clients display their canonical liters as a fallback, without
inventing an original unit. Private stock metadata remains outside public brew
entries. The existing undeployed finished-mead migration adds two scalar fields
and enforces paired positive display values with volume units.

Cover images (#512) add `GET`/`PATCH` `/brews/{brew_id}/cover` and
`/recipes/{id}/cover`, plus recipe photo collection/item endpoints mirroring brew
photos. Selection accepts `{ image_id: UUID | null }`; reads return a bounded
photo projection or `null` and `can_set`. Public reads explicitly opt in with
`public=true` and require an active owner and current record visibility; brew
photos additionally require their linked recipe to be public. Viewing is free,
including signed-out visitors. New uploads and selection require premium;
removing a selection or retained photo remains available after expiry. Recipe
uploads reject `entry_id`. All image authorization responses prohibit caching.
These four paths are approved additions excluded from historical endpoint parity.

Successful new recipe photo uploads atomically select the uploaded photo as the
recipe cover while retaining earlier photos. Replaying a successful operation
does not override a later cover selection; failed uploads preserve the cover.

Brew photo uploads accept optional `set_as_cover: true` for the cover picker.
New uploads with this flag select the cover atomically; ordinary gallery/entry
uploads preserve the selection. The flag participates in upload idempotency,
and a completed-upload replay never overrides a later selection. Recipe uploads
remain automatic and reject this brew-specific option.

Brew list, detail, mutation and public brew projections, and the recipe record,
include `cover_image_id` (UUID or `null`). Lists use it to skip cover requests for
records without a cover; images are still read through the cover endpoint,
which rechecks visibility. Removing a photo, its entry, its record or the
owner's account clears any cover that references it in the same transaction, so
a non-null value always names a live image. The generic recipe update ignores
`cover_image_id`; covers change only through the cover endpoints.

The Mobile public recipe list (#635) documents the optional `cover_image_id`
that `GET /recipes/public` items already returned, so list rows can show
covers. The response is otherwise unchanged; older servers that omit it still
validate. Mobile reads public covers and thumbnails with `public=true`.

Annual Premium (#538) adds optional JSON `{interval: "month" | "year"}` to
`POST /account/premium/stripe/checkout`; an omitted body still selects monthly.
Unknown intervals and supplied price/account fields return 400. Account Premium
status includes the $50 annual price, annual-sales availability, current billing
interval and a pending interval change. `POST /account/premium/stripe/plan`
schedules a verified owned Stripe subscription to change interval at renewal,
with `{interval, effectiveAt}` returned; no current-period proration occurs.
This is an approved addition excluded from legacy path parity. The internal
`/cron/premium-allowances` delivery endpoint requires cron authentication and is
excluded from public OpenAPI like the existing maintenance routes.

The reviewed annual-Premium document SHA-256 is
`fe5fcc40a92bb62c9469135f09d5773b9e1f484173ba44928e380c1cd6d02e96`.
Generation preloads a small compatibility fix for `next-openapi-gen` 0.10.5:
an empty type-alias map is still a completed scan. The original CLI, schema
resolver and normalizer remain in use; an integration regression verifies
that separate schema lookups do not repeatedly rescan the project.

Premium administration (#670) adds staff-only `GET /admin/premium` and
`GET`/`POST /admin/premium/{userId}` runtime contracts. The POST requires an
explicit confirmation, reason, operation UUID and reviewed manual membership
version. Existing `/admin/*` exclusions keep these paths out of the public
reference. See [Premium administration](../admin-premium.md) for snapshot,
reporting and accounting definitions and historical coverage limits.
