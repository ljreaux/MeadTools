# Versioned BJCP classification and anonymous helper chat (#620)

Status: architecture approved by the maintainer on December 2, 2026; implementation
is in progress. The maintainer clarified that chat is solely for recommending
2026 BJCP categories with official links. The implemented v1 classifier accepts
2026 only; 2015 compatibility is retained through the untouched legacy category
semantics and edition snapshots. The document below records the original
proposal; [the current service contract](../bjcp/bjcp-classification.md) takes precedence
where implementation narrows it. This approval does not enable hosted chat or
authorize real-model evaluations. Issue [#620](https://github.com/ljreaux/MeadTools/issues/620)
requires schema/public-contract agreement before implementation and agreement
on anonymous chat policy before implementing that service. No hosted database
changes or helper-project changes are authorized by this document.

## Existing boundaries and helper compatibility

- `BjcpIngredient` maps to `bjcp-ingredients`, with UUID identity and nullable
  `label`, `value`, and legacy `category`. Public `GET /api/bjcp-ingredients`
  currently serializes those rows; admin POST is separate.
- `search_ingredients` returns the brewing catalog's **integer** IDs, names,
  categories and Brix. Those are not BJCP UUIDs. Neither labels nor numeric
  IDs can silently substitute for a BJCP identity.
- Hosted chat and MCP already share catalog adapters in
  `apps/web/lib/ai/agent-catalog-lookups.ts`. Authenticated chat has account
  access, persisted conversations and credit accounting; see
  [current architecture](../chat/hosted-chatbot-architecture.md).
- The helper's local WIP was inspected read-only. Its 2026 loader expects an
  array with `label`, `value`, and independent `category2026`; missing metadata
  rejects the response and leaves its bundled fallback available. Accepted
  groups are `pome`, `grape`, `berry`, `stone`, `fruit`, `spice`, `vegetable`,
  `malt`, `hops`, and `experimental`. It skips `bochet`, `barrel`, and null.
  It currently discards server IDs and deduplicates names. Its local classifier
  assumes sensory attributes and does not yet establish the proposed HTTP/chat
  contract. These are integration gaps to address later in that project.

## Proposed schema and catalog release

Keep `BjcpIngredient` identities and all existing column meanings. Add a related
`BjcpIngredientClassification`, keyed uniquely by `(ingredient_id, edition)`:

| Field | Proposed storage and meaning |
| --- | --- |
| `ingredient_id` | UUID foreign key to existing BJCP ingredient; deletion restricted |
| `edition` | Validated text, initially `2015` or `2026` |
| `status` | Validated text: `reviewed`, `unknown`, `ambiguous`, `process` |
| `group` | Nullable validated edition-specific group; required only for reviewed ingredients |
| `legacy_category` | Nullable verbatim 2015 category snapshot, including unrecognized historical values |
| `process_kind` | Nullable validated process identifier, only for process records |
| `source_url`, `notes` | Nullable text for reviewed provenance and uncertainty |
| `reviewed_at` | Nullable `timestamptz`; required for reviewed/process decisions |
| `updated_at` | `timestamptz` |

Use database checks for edition/status/group combinations and shared runtime
validation. The composite key indexes the foreign key; add `(edition, status)`
for catalog release queries. Anonymous clients have read access only through
bounded server projections; no direct table grants for writes.

For 2015, snapshot every category exactly, including null. An explicit mapping
to canonical rule groups must preserve historical data; unrecognized categories
remain unresolved. Do not claim the helper's historical rule bugs are normative
BJCP rules. For 2026, use the helper's ten group tokens above. Process records
use structured process identifiers, not ingredient groups. Unknown/ambiguous
rows have no inferred group. Review pear, quince, mango, prickly/cactus pear,
peppercorn versus chile pepper, zest versus juice, hops, and process-like rows
individually. Never classify by a request-time substring search.

Backfill from a committed, reviewed identity manifest. Verify UUIDs against an
authorized catalog export before writing it: there is no BJCP seed dataset in
the current seed directory. The manifest must detect missing/unexpected rows
and report coverage rather than silently match names or invent production UUIDs.
Keep normal local seeds aligned. Review schema, migration and complete backfill
together; regenerate `db:erd` and run `db:erd:check`. Follow repository migration
history rules and never reset the normal local database for this work.

Publish `category2026` on the legacy array only after the complete manifest is
reviewed. Keep every old field and its value unchanged. Map reviewed groups to
their tokens, unresolved rows to null, and compatible process rows to `bochet`
or `barrel`; other processes map to null. This is a compatibility projection,
not the full uncertainty contract. Prevent malformed nullable labels/values
from unexpectedly breaking the WIP loader: report catalog readiness before
activation rather than silently delete legacy rows.

## Shared domain and deterministic contract v1

Add `@meadtools/bjcp-domain`, with no React, Prisma, provider or Next dependency.
It owns strict input/result schemas, edition-specific style metadata and rules,
and a pure classifier accepting a resolved catalog snapshot. Web/HTTP, MCP and
hosted chat inject the same read-only resolution adapter. HTTP runtime schemas
re-export domain contracts through `@meadtools/api-contract`; do not duplicate
rule logic there. Shared agent tools wrap this domain implementation.

Require `contractVersion: 1` and `edition: "2015" | "2026"`. Proposed inputs:

- `ingredients`: at most 50 discriminated references, either
  `{kind: "catalog", bjcpIngredientId: UUID}` or
  `{kind: "custom", name, group: <edition group> | null}`. Each may specify
  `prominence: "background" | "noticeable" | "dominant" | "unknown"`.
  Catalog references cannot override their group. Missing IDs are explicit
  resolution questions, not custom ingredients created automatically.
- `attributes`: independently nullable sweetness (`dry`, `semi_sweet`, `sweet`),
  carbonation (`still`, `petillant`, `sparkling`), declared strength
  (`hydromel`, `standard`, `sack`), and measured `abvPercent` (0–100).
  Omission is unknown. Measured ABV does not establish perceived sweetness;
  conflicting declared strength/ABV produces a caveat or question.
- `honeyVarieties`; `caramelizedHoney` with presence and sensory prominence;
  `aging` with wood prominence, wood type, barrel type, prior contents and
  prior-contents prominence; optional `baseStyleCode` validated for the edition.
- `polish`: variety, honey/water ratio with explicit basis, maturation and
  traditional-character details; `otherProcesses`: bounded descriptions of
  unusual fermentation or other processes. Missing traditional facts prevent
  an unconditional Polish recommendation.
- `allergens`: caller-supplied known declarations plus whether information is
  incomplete. An empty or missing list never means allergen-free.

Bound free text to 500 characters per field, names to 160, arrays to 50 entries,
and deterministic HTTP bodies to 32 KiB; reject unknown fields and excessive
nesting before resolution. Final property-level schemas/examples are part of
the first implementation review, following agreement on this contract shape.

Results always include `contractVersion`, `edition`, `rulesVersion`,
`catalogVersion`, `status` (`classified`, `needs_clarification`, `unsupported`),
nullable `recommendation` (code/name), `alternatives`, stable reason codes and
explanations, official source URLs, and path-addressed clarification questions.
Return `missingDeclarations`, `caveats`, and separate `entry` fields:
`attributes`, `requiredAdditionalInformation`, `optionalInformation`,
`allergenInformation`. Each declaration retains its source input and requirement.
An incomplete declaration may accompany a known style; unresolved style-affecting
facts must prevent an unconditional recommendation. Never fill sensory facts
from ingredient presence or the helper's initial UI defaults.

Rules are edition-specific, covering traditional sweetness, fruit groups and
mixtures, herbs/spices versus vegetables and combinations, malt/hops, caramelized
honey, Polish parameters, wood/prior-contents character and experimental
combinations. Evaluate the underlying base style before aging eligibility;
do not let aging erase experimental characteristics. Review every style and
entry requirement against official sources before implementing precedence.
The WIP helper is a source of examples, not the authority for these rules.

Keep competition text formatting outside classification. An optional formatter
may accept a 255-character limit per Required/Optional field and return an
overflow warning plus the complete text. Never silently truncate declarations,
combine allergens with required information, or map a competition's five
sweetness choices into three without an explicit caller choice.

## Proposed public HTTP and MCP delivery

| Operation | Proposed behavior |
| --- | --- |
| `GET /api/bjcp-ingredients` | Existing array plus reviewed `category2026` bridge; legacy 2015 fields unchanged |
| `GET /api/bjcp/catalog?edition=2026` | Versioned envelope with stable BJCP IDs, statuses, groups/process metadata and sources; explicit edition required |
| `GET /api/bjcp/styles?edition=2026` | Versioned style metadata and field-specific official entry requirements |
| `POST /api/bjcp/classify` | Deterministic request/result v1; no account or model required |
| `classify_bjcp_mead` | Same domain input/result through existing authenticated MCP boundary |
| `lookup_bjcp_styles` | Edition plus optional validated style code; same metadata as HTTP |

Extend `search_ingredients` with an optional edition-aware BJCP catalog mode
while retaining its empty-input brewing response unchanged. The new mode returns
BJCP UUIDs in an explicitly discriminated response. This reuses discovery while
including spices and processes absent from the fermentable catalog. Do not
silently convert integer brewing IDs to BJCP UUIDs or change recipe-tool results.
Update the tool description, runtime schema, provider schema, discovery fixtures
and guidance together. Existing MCP auth, Premium, quotas and account-read
consent remain in force; public data does not imply an anonymous MCP endpoint.

Publish these deterministic routes in OpenAPI. Return 400 for invalid requests,
413 for oversized bodies, 429 for rate limits, and 503 for catalog unavailability.
Valid but unresolved classification returns 200 with structured questions.
Use explicit safe DTOs rather than serializing relations. Public read CORS may
remain `*` without credentials. Classify allows JSON POST/OPTIONS without
credentials; preflight and failures must also carry appropriate CORS headers.
Bound deterministic requests independently (proposed 60/IP/minute) without
coupling their availability to chat spend. Use versioned ETags for catalogs;
do not cache personalized chat or submit sensitive request text to logs.

## Anonymous hosted chat contract and proposed launch policy

Use separate routes, session storage and orchestration entry points from account
chat. Allow only `classify_bjcp_mead`, edition-aware BJCP ingredient discovery,
and `lookup_bjcp_styles`. Construct the dispatcher from this exact allowlist;
never pass account adapters, general wiki/web fetch, recipe/brew tools or mutation
handlers. Reject unauthorized tool names at execution as well as discovery.

Proposed JSON endpoints, documented for the external helper in public OpenAPI:

- `POST /api/bjcp/chat/sessions`: allowlisted Origin, server rate checks, returns
  opaque bearer session token, expiry and remaining-turn metadata. Store only a
  token hash; browser keeps the token in memory. No cross-site cookies.
- `POST /api/bjcp/chat/turns`: bearer session plus `{requestId: UUID, message}`;
  server loads its own transcript. Return `{requestId, answer, classification,
  questions, usage: {remainingTurns}, expiresAt}`. Classification is nullable
  unless produced by the deterministic tool. Retries with the same request ID
  and payload replay a completed response without another provider charge;
  conflicting payload returns 409. In-flight retries return 409 with retry advice.
- `DELETE /api/bjcp/chat/sessions/current`: bearer-authorized transcript/session
  deletion, 204, without refunding admission quotas or spend.

Allow exact deployed helper/MeadTools origins, plus explicitly configured local
origins; reject missing/unapproved Origins on browser session/turn requests.
Use `Vary: Origin`, allow Authorization/Content-Type and OPTIONS without bearer
auth, expose Retry-After, and set `Cache-Control: no-store` on all chat responses.
CORS is a browser control, not abuse prevention. Trust only deployment-verified
client IP metadata, never arbitrary forwarding headers.

Proposed conservative limits, all awaiting maintainer agreement:

| Control | Initial proposal |
| --- | --- |
| Session | 30-minute absolute expiry; initial description plus two follow-ups (3 user turns); no sliding renewal |
| Session issuance | 5/IP/hour and 20/IP/day; global 100/hour |
| Turns | 5/session/minute and 30/IP/hour; aggregate 100/IP/day across renewals |
| Body/message | 8 KiB JSON; 2,000 characters per user message |
| Provider input | At most 6,000 input tokens per completion, including tools/system/history |
| Provider loop | At most 3 completions and 4 tool executions per user turn |
| Output | 600 output tokens/completion; 1,800 aggregate per turn |
| Time/concurrency | 30 seconds total; 1 turn/session, 2/IP, 5 global |
| Spend | Separate anonymous pool: USD 5/day and USD 50/month, both hard ceilings |
| Retention | Session/transcript purged at expiry or deletion; abuse counters 48 hours; cost-only ledger 90 days |

These figures are proposals, not authorization to spend. Select and review the
model and effective pricing before launch; anonymous settings must not inherit
account chat's larger budgets or grant account credits. No real-model evaluation
is authorized by this document. Explicit approval must name model and turn count.

Persist quotas, expiring concurrency leases, request idempotency and the spend
ledger across instances. Acquire admission atomically and reserve a conservative
worst-case provider cost before dispatch, covering every permitted completion
and tool-result context. Count reasoning/output under the provider's enforced
output cap. Reject unpriced models or missing/unhealthy enforcement storage.
Reconcile actual usage atomically; retain uncertain reservations after crashes
or aborts until safely reconciled. Expiring a concurrency lease must never free
an unresolved spend reservation. Include outstanding reservations in both spend
ceilings so simultaneous requests cannot overshoot them. Provider account limits
are an additional backstop, not the sole cutoff.

Use a separate default-off administrative disable switch checked before admission
and every subsequent provider dispatch. Report aggregate requests, refusals,
quotas, reserved/settled cost and errors without transcript text, tokens or raw IPs.
Use keyed IP hashes with a rotation/overlap scheme that preserves active windows;
session renewal or key rotation cannot clear broader quotas. Confirm provider-side
data retention and user disclosure before launch; application expiry alone does
not promise provider deletion.

Return structured `{error: {code, message, retryAfterSeconds?}}`: 400 invalid
input; 401 expired/invalid session; 403 disallowed origin; 409 request conflict;
413 too large; 429 `SESSION_QUOTA`, `IP_QUOTA`, or `BUSY`; 503
`CHAT_DISABLED`, `BUDGET_EXHAUSTED`, or `SERVICE_UNAVAILABLE`; 504 timeout.
Use Retry-After only when a reliable retry time is known. Never fall through to
account chat or charge an account wallet. Preserve the helper's deterministic
form and user selections when any catalog/classifier/chat request fails.

## Implementation and verification sequence after agreement

1. Review identity manifest, schema and exact v1 schemas/examples. Implement
   domain fixtures covering both editions, all style codes, missing facts,
   false name matches, competing process rules and declaration separation.
2. Add reviewed migration/backfill and normal local seed support; verify legacy
   row/response equality apart from the additive bridge, constraints, manifest
   coverage and generated ERD. Migration execution tests use a guarded isolated
   database; normal preview data stays intact.
3. Wire public HTTP, MCP discovery and authenticated chatbot adapters to the
   same domain. Generate contracts/OpenAPI, review parity changes, run contract,
   domain, agent, web, package-boundary and relevant type checks. Verify MCP
   grants remain unchanged and refresh clients for discovery tests.
4. Implement anonymous policy with fake providers and deterministic clocks.
   Test parallel instances, renewals, IPv4/IPv6 normalization, spoofed IP headers,
   expiry/deletion/replays, body and token bounds, exhausted/unknown budgets,
   crashed reservations, lease expiry, retries and the disable switch. Prove
   private/mutation tool execution is impossible, including injected tool names.
5. Verify helper integration against its current WIP in separately authorized
   helper work: stable IDs/custom selections, stale catalog versions, fallback,
   cancellation, unavailable chat and field limits. Do not silently activate
   compatibility based only on `category2026` appearing.
6. Review operational settings, exact origins, model/pricing, retention and
   spend approval before enabling anonymous chat. Provider evaluation requires
   its own explicit model/turn-count approval. Record runtime readiness and
   actual client verification separately.

## Review decisions

Approve or revise the related-table design and curated manifest; additive legacy
bridge and edition-aware discovery; deterministic v1 shape and public paths;
and the anonymous session/limits/budget/retention policy above. Implementation
can then proceed on the current #620 branch. The issue remains open until its
implementation, client verification and operational acceptance criteria pass.

Sources for the rule review: [official 2026 guidelines](https://www.bjcp.org/style/2026/mead/),
[official past guidelines](https://www.bjcp.org/style/2015/), and the
[helper repository](https://github.com/ljreaux/bjcp-mead-style-helper).
Local WIP observations describe the read-only inspection on the proposal date;
they are not claims about the helper's published main branch.
