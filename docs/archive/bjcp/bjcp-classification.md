# BJCP 2026 classification services (#620)

The purpose of helper chat is to translate a description of a mead into the best
2026 BJCP category, with an official category link. It asks about facts that
could change the category. It does not provide general brewing chat or select
2015 categories. The deterministic helper remains usable when chat is disabled.

The chatbot parses descriptions and follow-ups into structured facts, looks up
ingredients when needed, and calls the deterministic classification tool. Only
the tool result supplies categories, clarification questions and official HTML
links. Sessions allow the initial description plus two follow-ups (three user
messages total). The last user correction takes precedence over earlier facts.

The retrieval experiment has been removed: no guideline index, document search,
PDF ingestion or Python preparation is needed to build or run this service.
Historical experiment results remain in the local evaluation archive.

The free helper defaults to GPT-6 Luna (`gpt-6-luna`). Reviewed standard
short-context rates on 2026-12-03 are $0.10/M input, $0.01/M cached input and
$0.50/M output ([official model pricing](https://developers.openai.com/api/docs/models/gpt-6-luna)).
Anonymous admission retains its conservative 125% input bound ($0.125/M), which
also covers standard short-retention cache writes. Pricing is an immutable
version in the feature migration, local seed and pricing-sync script; historical
hosted pricing remains unchanged.

This branch implements the shared domain, HTTP/MCP adapters, curated catalog
backfill, and bounded anonymous chat service. Deployment, live-provider
evaluation, actual external MCP discovery and full helper-client integration
remain separate verification steps. The helper repository is unchanged.

## Rules, identity and compatibility

`@meadtools/bjcp-domain` owns the strict schemas, 17 style definitions, official
URLs, classifier and anonymous fact-extraction workflow. `rulesVersion` is
`2026.8`. `catalogVersion` hashes the exact current catalog projection in UUID
order. Domain rules never query a database or call a provider. A classification
can be incomplete even though entry attributes are known, and a known category
can still be missing competition declarations.

`polish.intended` defaults to false. Set it when the brewer explicitly describes
Polish mead, even if the variety or mature character is unknown, and retain it
on follow-ups. Within that intent, an exact supplied liquid-to-honey ratio can
resolve the variety; juice replaces water in the ratio. A ratio alone does not
establish Polish character. Missing distinctive mature character prompts one
category clarification. Once that character is stated, unreported technical
specifications qualify an M4C best fit instead of blocking it behind a questionnaire.
No missing values are populated. Explicit conflicting ingredients, ratios or
specifications still select M4F; explicitly absent Polish character uses the
ordinary ingredient-based category. The variety remains an entry declaration
when neither named nor resolved from a supplied ratio.

`BjcpIngredientClassification` is keyed by ingredient UUID and edition. The
committed 240-record manifest preserves the existing identities. The migration
copies every 2015 category verbatim into `legacy_category`; it never changes an
existing ingredient. Its 2026 joins require exact UUID, label and value. Renamed
or unfamiliar rows receive `unknown`; Bergamot is explicitly ambiguous about
preparation. Process records require structured process details rather than
being misclassified as ordinary ingredients. The local seed uses the same
manifest without overwriting existing catalog records or classifications.

The legacy `/api/bjcp-ingredients` array gains nullable `category2026` metadata;
every old field retains its meaning. Process bridge values are `bochet` and
`barrel`, which the helper WIP skips; other processes and unresolved rows are
null. The versioned endpoint retains uncertainty and process information that
this compatibility field cannot express.

BJCP ingredient UUIDs differ from the brewing catalog's integer IDs. Empty-input
`search_ingredients` retains its old brewing response. With `edition: "2026"`
and optional `query`/`limit` (default 10, maximum 20), it returns a discriminated
`{kind: "bjcp", edition, catalogVersion, ingredients}` response. Names may be
searched for discovery; the classifier resolves catalog selections by UUID.

## Public HTTP contract

The generated [OpenAPI document](../../../apps/web/public/openapi.json) publishes all
six `/bjcp/*` operations. Query/header metadata and runtime Zod schemas are
reviewed with the generated contracts. Operational cron routes remain excluded.

| Method and path | Contract |
| --- | --- |
| `GET /api/bjcp/catalog?edition=2026` | `{contractVersion:1, edition, catalogVersion, ingredients}`; versioned ETag; each row exposes status, group, process kind and provenance |
| `GET /api/bjcp/styles?edition=2026` | `{contractVersion:1, edition, rulesVersion, styles}`; codes, official URLs, required/optional declaration metadata |
| `POST /api/bjcp/classify` | Strict domain v1 input/result; no account or provider; 32 KiB body and 60 requests/IP/minute |
| `POST /api/bjcp/chat/sessions` | No body; exact approved Origin; 201 with `{token, expiresAt, remainingTurns}` |
| `POST /api/bjcp/chat/turns` | Approved Origin and anonymous bearer token; strict `{requestId: UUID, message}`; 200 with `{requestId, answer, classification, questions, usage:{remainingTurns}, expiresAt}` |
| `DELETE /api/bjcp/chat/sessions/current` | Approved Origin and bearer token; 204 after transcript/session deletion; retained cost ledger and quotas are not refunded |

Public deterministic operations allow credential-free CORS. Chat uses an exact
server allowlist, bearer tokens held in browser memory, no cross-site cookies,
`Vary: Origin`, preflight support and `Cache-Control: no-store`. A MeadTools
account token is not a BJCP anonymous session token. Missing/unapproved Origins
are rejected on browser chat requests. CORS alone is not an abuse control.

Minimal deterministic request, with incomplete entry declarations allowed:

```json
{
  "contractVersion": 1,
  "edition": "2026",
  "compositionComplete": true,
  "ingredients": [
    {"kind": "custom", "name": "Pear", "group": "pome", "prominence": "noticeable"}
  ],
  "attributes": {"sweetness": "dry"}
}
```

This recommends M2A Cyser and returns its official 2026 link. Missing carbonation
and strength are entry-declaration issues, not grounds to invent those facts.
Prefer a catalog reference `{kind:"catalog", bjcpIngredientId: UUID, prominence}`
after discovery. Custom groups may be null; unresolved identities produce
focused questions. Rules version `2026.2` distinguishes a best category fit from
a complete competition entry:

- Unspecified composition (`null`, the default) allows a best fit based on the
  described additions, with an explicit qualification. `false` means the caller
  knows additions are missing and requires clarification.
- Named fruit/spice additions with unknown prominence allow a qualified best
  fit assuming those additions are perceptible. This does not populate sensory
  facts. Explicitly imperceptible additions remain excluded where appropriate.
- Caramelization balance, wood/prior-contents character, experimental process
  character and traditional sweetness still require answers when they can
  change the category. Missing carbonation/strength declarations do not block
  an otherwise supported category.
- Empty or null-only Polish data does not establish Polish intent. A named
  Polish variety or stated distinctive Polish character starts that workflow.
- Reviewed ingredient identities correct a model-supplied group. Explicit
  culinary aliases support plural mangoes and roasted coffee beans while
  preserving juice/zest and peppercorn/chile distinctions. Lactose is handled
  as a noncatalog experimental addition, without a fabricated database ID.

Sweetness is never derived from ABV. Wood and prior barrel contents are separate
sensory inputs. Polish classification distinguishes stated mature character from
unverified specifications and explicit conflicts. Bochet additions must support
the caramelized honey character.

Rules version `2026.5` treats described smoking and mixed-culture fermentation
as supporting a qualified M4F best fit, including cases 45 and 46. Unknown
prominence stays unknown and produces a caveat rather than blocking the style
behind a sweetness question. Explicitly absent character or an explicitly
nonexperimental process still permits the ordinary base category. Historical
evaluation snapshots are retained; current regression fixtures reflect this
reviewed expectation.

Results separate `entry.attributes`, `requiredAdditionalInformation`,
`optionalInformation` and `allergenInformation`. Required declarations retain
their input paths. Missing allergens never establish allergen-free status.
Text-box limits such as 255 characters belong to the consuming UI; the service
does not silently truncate or combine declaration fields.

Error envelope: `{error:{code,message,retryAfterSeconds?}}`. Validation uses 400;
invalid/expired sessions 401; origin rejection 403; replay conflicts/in-flight
requests 409; size/context limits 413; quotas/concurrency 429; disabled,
unavailable or budget-exhausted service 503; execution timeout 504. Reliable
retry times also use `Retry-After`. Valid unresolved classification uses HTTP
200 with `needs_clarification`. Clients must preserve their deterministic form
and custom selections on all service failures.

## MCP and authenticated chat

`classify_bjcp_mead` accepts the same domain facts and returns the same result as
HTTP. `lookup_bjcp_styles` accepts `{edition:"2026", code?}`. Both are read-only;
MCP retains its existing authentication, Premium, usage and account-read consent
boundaries. Existing clients must refresh discovery. SDK in-memory discovery
tests are not evidence that an external client refreshed or completed OAuth.

The classification tool also returns a server-authored `answer` with canonical
links, qualifications and category-changing questions. Hosted and MCP policies
instruct clients to use the returned category, qualifications and questions as
the authority rather than guessing another category or constructing URLs.
Hosted chat and external MCP clients write the final explanation from those tool
facts. Hosted chat does not replace a requested explanation with the short
server-authored answer. A named personal recipe must first be retrieved, including
its additives; a recipe title alone is insufficient to classify the saved recipe.

Shared fact-extraction guidance lets the model use culinary knowledge and the
existing tool groups for known ingredients, including ingredients absent from
the catalog. A catalog miss alone does not require `group:null` or a question.
Routine preparation remains separate from actual special treatments or
fermentation character. Questions are for genuinely missing category-changing
facts; `missingDeclarations` are competition-entry details. This guidance is
shared by hosted/MCP instructions and the anonymous helper, without adding
category rules or process-name filters. The local anonymous provider adapter uses `gpt-6-luna` with medium reasoning; its existing 600-token output and tool/context/spend bounds
remain unchanged. The model-specific live evaluation remains separate from offline checks. Hosted chat retains its own GPT-5.6 Luna default.

Anonymous chat leaves only the classification tool available on the third
extraction call, so ingredient searches cannot consume every classification
opportunity. A fourth provider call is reserved for a conversational explanation
after the classifier returns. Admission reserves all four calls, with the same
per-call token limits and total request deadline; actual usage includes the
explanation. Hosted chat settings are unchanged.

Anonymous chat keeps the shared presenter's authoritative category and official
links, then appends a short model explanation grounded in the classifier's
reasons, uncertainty and the conversation. The explanation receives no tools.
It can address “why,” acknowledge corrections and focus a relevant follow-up;
it must not invent category rules or settle uncertainty the tool did not resolve.
Empty responses, unexpected tool calls, new category codes and model-supplied
links fall back to the presenter alone. These output checks do not prove the
semantic accuracy of free prose; live evaluation must check that separately.
If explanation context exceeds the byte bound, the presenter is returned without
another call. Provider errors or unknown usage still retain the reservation
through the existing failure path rather than settling an incomplete cost.
Invalid structured facts may be repaired within the three extraction calls;
fallback diagnostics expose only a fixed internal failure code, never raw
provider arguments or user text in logs. Exhaustion reports that classification
could not be completed instead of asking the user to repeat already supplied facts.
Version `2026.6` adds reasons for the existing experimental-ingredient and
fruit-plus-spice decisions; it does not change category selection. Validation
repair returns schema-owned allowed root fields, enum choices and expected types,
without echoing rejected values. Completion logs serialize the failure code and
validation paths/codes as metadata. Output-token exhaustion has its own failure
code, and truncated explanations are discarded. The bounded input allowance is
doubled so the saved browser history plus lookups can support both follow-ups.
Version `2026.7` separates Polish category clarification from entry/specification
confirmation, and explanation prompts receive only the presenter's focused
questions. The extraction prompt explicitly lists the permitted fact root
fields; strict validation still rejects extra fields rather than silently
discarding potentially meaningful facts. Safe diagnostics distinguish invalid
tool arguments from invalid facts.
Version `2026.8` exposes each supplied Polish conflict in structured reasons and
the deterministic answer, including the received value and applicable limit for
ratio, maturation, ABV, carbonation and fruit-juice replacement. Nontraditional
ingredient and vegetable-group assessments are identified explicitly. When
individually plausible values cannot jointly fit any variety, the reason names
the supplied combination without inventing a variety. Category decisions are
unchanged. These reasons describe facts supplied to the classifier, which may
have been extracted incorrectly; they do not establish what the user actually
said. Explanations must acknowledge contradictions with the user's description.

Authenticated hosted chat uses these shared tools through its existing catalog
adapter. Anonymous chat has its own dispatcher, exposing BJCP ingredient search,
classification, and a no-argument scope-redirect action. Explicit unrelated
requests are redirected before model dispatch when the conservative prefilter
recognizes them; other unrelated intents use the model's scope action. Both
return a fixed message with no fabricated category or caller-provided link.
Mixed requests may classify the actual mead only. These checks supplement the
output allowlist; they are not a universal semantic or injection-proof filter.
It cannot reach the general recipe-agent dispatcher,
private/public recipe or brew tools, wiki/web retrieval, writes or account
adapters. The provider supplies facts and explains the result; category selection
and official URLs remain supplied by the deterministic classifier. The
anonymous classifier tool wraps facts in `inputJson` to keep the provider's
tool schema small; normal HTTP/MCP consumers use the structured schema directly.

## Admission, spending and operations

Normal activation uses `BJCP_CHAT_ENABLED=true` with the required credentials
and origins. The database row defaults to enabled and acts as an emergency
override, rechecked with configuration before every provider dispatch. The
follow-up migration enables the row created by the original migration; no
second manual activation is required. Subsequent deploys and reseeding preserve
an operator's emergency shutoff. An operator can disable immediately with:

```sql
UPDATE bjcp_chat_control SET enabled = false WHERE id = true;
```

Configuration belongs in private environment settings:

See the [Preview/Production rollout checklist](bjcp-rollout.md) for required
variables, activation order and migration verification boundaries.

| Variable | Purpose |
| --- | --- |
| `BJCP_OPENAI_API_KEY` | Dedicated helper key; no fallback to the account chatbot key |
| `BJCP_OPENAI_MODEL` | Optional helper-only override; defaults to `gpt-6-luna`, independently of hosted chat; requires reviewed effective OpenAI pricing in `credit_pricing_versions` |
| `BJCP_CHAT_ENABLED` | Default-off deployment switch |
| `BJCP_CHAT_ALLOWED_ORIGINS` | Comma-separated exact origins, including explicitly approved local origins |
| `BJCP_CHAT_ABUSE_SECRET` | Independent stable random secret, at least 32 characters; HMACs normalized trusted client IPs |

Keep the abuse secret stable across API-key renewal and across server instances.
To rotate it, disable chat, wait at least 48 hours for all abuse windows/session
identities to expire, then rotate and re-enable after review. Do not rotate it
along with a 30-day provider key. Vercel requests use the deployment-controlled
`x-vercel-forwarded-for` header. Other production hosts fail closed until a
trusted addressing adapter is implemented. Local development uses loopback.
IPv4-mapped and equivalent IPv6 spellings share their respective quota identity.

| Limit | Enforced value |
| --- | --- |
| Session | Absolute 30-minute expiry; initial message plus two follow-ups (3 total) |
| New sessions | 5/IP/hour, 20/IP/day, 100 globally/hour |
| Turns | 5/session/minute, 30/IP/hour, 100/IP/day across renewals |
| Concurrency | 1/session, 2/IP, 5 globally; 35-second leases |
| Request | 8 KiB JSON, 2,000-character user message |
| Provider | Up to 3 extraction completions plus 1 explanation, 4 tool calls, 600 output tokens/completion, 30-second total deadline |
| Provider input | 11,488 UTF-8 serialized bytes including system/history/tools, plus a 512-token framing allowance within the 12,000-token reservation |
| Spending | USD 5/day and USD 50/month, UTC; independent of account credits |

Database admission uses a global transaction advisory lock. Request IDs are
session-scoped and bind to a message hash. Completed retries replay the result
without another provider call; remaining-turn metadata reflects the current
session. In-flight/uncertain retries return 409. Session deletion and renewal
cannot clear IP quotas. All model dispatches use a pre-reserved worst-case cost
at reviewed pricing. Input tokens use a conservative 125% cache-write price
bound, even when cache reads would cost less; the ledger records that pricing
suffix. Known usage settles at this conservative rate; failures with
uncertain usage retain it. Expiring a concurrency lease does not release money.
Unresolved reservations remain in both spending windows, including across UTC
day/month boundaries; successful costs are accounted at completion. No anonymous
operation reads or charges an account credit wallet.

Expired sessions/transcripts are removed during admission and by the existing
five-minute chat maintenance cron. Thus physical cleanup may lag expiry by up
to a cron interval; expired data is immediately inaccessible. Deletion scrubs
cached responses immediately. IP metadata is scrubbed after 48 hours; cost-only
ledger entries remain for 90 days. Metadata logging includes usage and whether
a category was determined, never transcripts, bearer tokens, raw IPs or keys.
Operators can inspect aggregate cost in the ledger without viewing a transcript.
Provider requests set `store:false`; verify provider-side retention and user
disclosure separately before public launch.

## Verification and remaining launch gates

```sh
git fetch origin preview main
node apps/web/scripts/verify-bjcp-migrations.mjs
npm run test:bjcp-domain
npm run test:recipe-agent
npm run test:api-contract
npm test --workspace @meadtools/web
npm run check:package-boundaries
npm run db:erd:check
```

The migration verifier starts and removes its own isolated Postgres 16 container,
stages fresh-ref committed migration histories, and runs actual Prisma deploys
for preview, production directly, and production upgraded through pending
preview migrations. It verifies the migration journal and a repeat deployment
with no pending migrations. It also checks
every manifest classification, preserved legacy rows (including null), renamed
and unfamiliar rows, database checks/FKs, RLS and revoked direct access. Real
Prisma transactions exercise concurrency, renewal quotas, idempotency, budget
exhaustion, lease expiry and cleanup. Actual route handlers run with a fake
provider to verify CORS, the dedicated-key transport, category links, retries,
disable behavior and the legacy bridge. Hosted databases and real models are
not used by these checks. This proves compatibility with committed histories;
it does not establish absence of live schema drift in hosted databases.

The helper frontend was implemented and exercised separately under maintainer
authorization. This repository supplies its backend contract. Browser checks
used the real helper UI for initial messages and two follow-ups, verified exact
official 2026 links, and exposed context/extraction problems now covered by
offline regressions and explicit conflict diagnostics.

`packages/bjcp-domain/test/fixtures/style-prompts-2026.json` contains reviewed,
hand-authored facts for all 50 descriptions. Those tests verify deterministic
category/question behavior, not model extraction accuracy. An approved full
50-description helper evaluation predates the final rules/prompt revisions;
it is not a final-version accuracy certification. Later focused browser batches
exposed intermittent extra-field rejection and a false Polish conflict. The
latest three-message Polish check on `2026.8` returned one relevant clarification
then qualified M4C twice, with official links; the false M4F did not recur. That
single passing sequence does not establish the intermittent issue is resolved.
See [evaluation procedure and limitations](bjcp-chat-evaluation.md).

External MCP client OAuth/discovery verification is separate from runtime tests;
refresh connections after tool/schema changes. Preview/Production activation
remains an operator step. All previous paid evaluation allowances are consumed;
repository rules require fresh explicit model, user-turn and spend approval.
