# Hosted chatbot architecture

> **Canonical current-state document.** This document describes the hosted
> chatbot in this repository. Code, Prisma schema,
> and committed migrations remain the source of truth when this document and
> implementation differ. Historical plans, reviews, and validation exports are
> evidence of decisions or test runs, not alternative architecture documents.

## Product and access model

MeadTools provides a private, authenticated recipe assistant for mead-focused
work. It can help draft and refine recipes, discuss mead-brewing process and
troubleshooting questions, retrieve MeadTools wiki guidance, route exact work
to MeadTools calculators, and find and read owned recipes and brews through
shared account tools. It is not a general-purpose assistant: clear non-mead
requests are
rejected before a provider call.

The feature is a controlled beta. A user must be active, the server-side chat
switch and provider configuration must be present, and the user must either
have an explicit beta grant or be covered by the administrator-selected
`all_active_users` rollout mode. Payment-restricted accounts cannot start
chat. The default rollout mode is `beta_allowlist`; granting chat access does
not grant credits.

The account experience provides the assistant, prompt-credit wallet, private
thread history, per-thread search/archive/restore/rename/delete, transcript
export, a recipe/brew context picker, and explicit recipe-save and brew-entry
confirmation actions. The compact launcher and full account page are views of
the same web feature, not separate assistants.

## Architecture boundaries

The reusable domain layer is deliberately independent of MeadTools-web:

| Layer                                                         | Responsibility                                                                                                                                      |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@meadtools/chat-domain`                                      | Thread limits and expiry, conversation contracts, bounded credit preauthorization, and whole-turn quoting.                                          |
| `@meadtools/credit-accounting`                                | Integer credit packs, effective-dated pricing selection, exact token-cost arithmetic, rounding, and ledger settlement math.                         |
| `@meadtools/recipe-agent`                                     | Provider-neutral policy, tool definitions/execution, catalog adapters, wiki-tool boundary, recipe-draft workflow bridge, and brew-action proposals. |
| `@meadtools/recipe-workflows`, schemas, core, and brew domain | Validated draft construction, MeadTools calculations, recipe representation, and reviewable brew-entry proposals.                                   |
| `@meadtools/wiki-knowledge`                                   | Reviewed versioned wiki index plus bounded retrieval from the canonical MeadTools wiki host.                                                        |
| `@meadtools/api-contract`                                     | Runtime request/response schemas and the generated OpenAPI/type surface for the web adapters.                                                       |

`apps/web` owns the product-specific boundary: Next route handlers, session and
admin authorization, Prisma persistence, the OpenAI and Stripe transports,
catalog/database lookups, streaming UI, and the existing recipe/brew mutation
adapters. A provider, database, or React component must not become the sole
home of mead domain behavior.

## Conversational behavior and evidence

The server receives only the new client message. It reloads the bounded,
owned transcript and latest structured draft from the selected thread, so a
browser cannot replace history or draft state. Deterministic fast paths handle
capability questions, explicit off-topic refusal and draft reset without provider
cost. Brewing calculations and calculator guidance stay in the model-led tool
loop. Packaging conflicts add a warning while allowing a requested recipe draft
to continue.

For provider-backed work, the shared agent can use validated tools to:

- build or explain a recipe draft and calculate a gravity target;
- search MeadTools ingredient, additive, and yeast catalog data;
- find/read owned recipes and brews and page through recorded brew history;
- search the bundled wiki index and fetch a selected canonical wiki page; and
- prepare, but never itself commit, a brew-entry proposal for an
  owned brew retrieved during the current turn.

Recipe results are produced and validated by the shared workflow, not by
model prose. User-supplied values take precedence over catalog defaults.
Catalog discovery is data for selection, not evidence or permission to replace
a supplied ingredient, amount, unit, stage, yeast, nutrient plan, or
stabilization choice. Drafts can contain labelled assumptions/defaults, but a
workflow returns focused missing-input or conflict information rather than
silently changing fixed constraints. The system preserves the distinction
between an explicit original-gravity target and an ABV-derived target.

Incomplete and failed draft results return to the bounded model loop so catalog
lookups or corrected arguments can resolve them. The model writes the final answer
from tool results; there is no deterministic draft-answer renderer, forced tool
sequence or argument rewrite. A successful draft replaces the active calculation
snapshot immediately within that turn, so a later explanation uses the revised
recipe. An incomplete or failed revision keeps the last successfully calculated
snapshot available. Genuine fixed-amount conflicts require a user
choice rather than an application rewrite of the amounts. The shared workflow
accepts fully fixed compositions within a 1 mL display-volume tolerance, preserves
explicit measurement bases, and retains six-decimal solved quantities. Practical
display rounding does not alter the recipe used for calculation.

The model may recommend a practical next step or ask a focused question, but
it does not have a general web tool and cannot invoke arbitrary calculations.
Exact calculator requests are directed to the existing MeadTools calculator.
Process and troubleshooting guidance uses the wiki index only to find likely
pages; a MeadTools-specific process claim must use a fetched canonical page
and the response includes its canonical citation. The retrieval layer permits
only HTTPS on `wiki.meadtools.com`, checks every redirect, requires HTML,
enforces response/text/link limits, and treats retrieved text and account
notes as untrusted reference data rather than instructions.

Known constraints are intentional: the assistant cannot guarantee that a
generative answer is exhaustive; it may ask for necessary data rather than
invent it; and exact calculations and packaging-safety decisions remain in the
deterministic workflows/calculators. The sparkling + stabilization +
fermentable-backsweetening conflict remains a prominent packaging warning. There is
no public-recipe search or arbitrary public-record access tool. Prompts that
say a draft is “inspired by” a public recipe are product-validation inputs, not
authorization to fetch that recipe or expose its private data.

## MeadTools data, recipe, and brew integration

Ingredient lookup exposes catalog name/category/Brix, additives expose their
canonical unit and dosage per gallon, and yeast lookup exposes the catalog
brand, strain, nitrogen requirement, tolerance, and temperature range. The
server filters invalid catalog data before it becomes a tool result. The
recipe agent validates tool arguments and returns shared workflow results;
the web route derives a validated `RecipeDataV2` snapshot from a completed
draft.

A completed draft remains unsaved until the brewer supplies a name and uses
the existing recipe-creation flow, including the chosen privacy setting. The
UI does not claim that drafting itself saved a recipe. The chat draft and the
created recipe are separate at present; `chat_drafts.saved_recipe_id` is not
written by the current save flow.

Hosted chat and MCP advertise the same seven shared account-read tools. Hosted
chat binds the database adapter to its authenticated chat user independently
of MCP scope authorization. Every lookup and timeline page is owner-scoped;
private recipes are included, with no arbitrary public-record browsing. Reads
return shared validated inputs, complete derived estimates, calculation units,
assumptions, and recorded reading/addition provenance. Missing/unsupported data
is explicit; bounded history is not proof of stability or of absent additions.
Saved advanced nutrient settings are readable but not editable through drafting.

The picker remains an optional shortcut. It returns safe summaries, rechecks
the selected ID's ownership, and supplies a minimal ID hint through the ordinary
read tools. Its reference is recorded for that user turn only. There is no
separate selected-context tool or forced attachment-first dispatch.

A successful owned get_brew result binds the existing brew-action proposal for
the current turn. A failed subsequent read clears that target; a prior turn,
list result or picker hint cannot supply it. Proposals never save an entry. The
browser shows the exact target/payload and invokes the existing ownership-checked
mutation only after the brewer confirms.

## Private conversation persistence

`chat_conversations` is the owner-scoped thread root. It records title,
active/archived state, sequence/capacity counters, activity timestamps, and
expiry. `chat_messages` stores only user-visible user/assistant text, status,
citations, and client-message id; it does not store raw provider prompts,
hidden reasoning, or raw tool payloads. `chat_drafts` stores versioned
validated draft snapshots, and `chat_generations` connects a visible assistant
message to non-content usage metadata. `chat_message_contexts` retains the
selected record id/label for that turn.

Threads are strictly owner-scoped in every read, write, update, and delete.
Client message IDs make repeated submissions idempotent. The transaction lock
and a partial unique index permit only one pending user turn per conversation,
so a concurrent tab is rejected before reservation/provider work. Active
threads accept at most 500 messages and 1 MiB of content; accepting a user
turn reserves room for an assistant answer. Thread/history pages contain at
most 100 results (50 by default), and provider context uses at most the most
recent 32 persisted visible messages.

Titles begin with a deterministic first-message fallback. On a first turn,
the service can make one compact tool-free title-generation request; invalid
or failed title generation leaves the deterministic title in place. Users can
rename titles, search them case-insensitively, archive/restore threads, and
delete a thread. Delete cascades the thread’s messages, drafts, generations,
and message-context rows. It does not erase separate usage, ledger, checkout,
or payment-recovery evidence.

Conversation expiry is 90 days after the most recent completed turn. The
daily authenticated maintenance route purges expired conversations. Pending
messages and unmatched reservations have a separate one-hour grace period and
are reconciled by the authenticated five-minute maintenance route. There is
currently **no implemented automatic deletion policy for usage events/windows,
credit ledger entries, checkout receipts, or payment-recovery records**; that
is future data-retention work, not a configured retention period.

## Provider architecture and cost telemetry

The active transport is direct OpenAI Responses API, defaulting to the tested
`gpt-5.6-luna` model at medium reasoning. Luna currently exposes an undated
identifier; this does not pin its behavior or lock its price. A monthly review
checks official pricing and model notices against the immutable billing snapshot.
Changing the configured model still requires reviewed pricing and validation.
The server requires the chat
enable switch and an OpenAI API key; the model may be overridden only through
the documented, bounded configuration path. `CHATBOT_OPENAI_MODEL` selects the
model, and `CHATBOT_REASONING_EFFORT` accepts `low` or `medium` (the default)
for tool-bearing turns; titles remain tool-free with no reasoning. The Luna
profile uses a separate immutable `gpt-5.6-luna` pricing version, included
in the pricing sync and seed. Model overrides require matching active pricing
and an approved evaluation. The historical mini price version remains available
for an explicitly configured rollback.
It sends `store: false`, keeps
conversation state in MeadTools rather than OpenAI, sets a 60-second timeout,
disables parallel tool calls, and maps provider errors to redacted
customer-safe failures. Recipe and yeast requests use automatic first-tool
selection. A model answer is not followed by an application-injected prompt
forcing a draft or adding recipe defaults. The shared policy requires fetched wiki evidence for process advice; the model
chooses the search/fetch calls rather than application-injected routing. A
saved-calculation walkthrough uses returned calculator facts and does not require
extra wiki research merely because it mentions stabilizers. Hosted and MCP draft-tool schemas
are generated from the shared workflow input, including finished-volume and
fixed-versus-fill amount guidance. It
does not automatically retry a completion, so a transport failure cannot
conceal a duplicate model charge.

The provider-neutral `ChatModelClient` interface is what the agent and title
generator receive. It normalizes messages, tool calls, structured-output title
responses, usage, provider request IDs, and errors. `OpenAIChatClient` is the
current adapter. `FireworksChatClient` and its historical pricing snapshot are
retained only for compatibility/rollback history; Fireworks is **not** the
active hosted production architecture and must not be configured as the normal
chat provider.

Each turn is bounded by validated request size, provider input characters,
tool calls, provider calls, per-completion output, combined output, and
combined provider tokens. Defaults are 4,000 output tokens, twelve tool calls,
fourteen provider calls, 8,000 combined output tokens, 160,000 provider-input
characters, and 100,000 combined provider tokens; overrides are clamped. The
cumulative token check runs between completions, so a final completion can cross
that threshold. A
first-thread title call is included in the turn’s measured provider usage.

Explicit BJCP category requests use a smaller set of recipe/brew reads,
ingredient lookup and classification tools. After those reads and a successful
classification, the model receives the tool result and writes the response,
including a requested explanation. The classifier supplies the category and
official link; hosted chat does not replace the explanation with a fixed short
answer. Named personal recipes must be retrieved before classifying their actual
ingredients, including additives. An unsuccessful initial name search returns one bounded owner-scoped candidate
page with `search.mode=broadened_candidates`. The original query is retained in
`search.requestedQuery`; `search.continuationQuery=null` means subsequent cursor
pages must omit the query. Candidates are not confirmed matches: the model must
compare names, ask about ambiguity, and retrieve the chosen recipe before
classifying. Exact matches, cursor searches, unfiltered browsing and failed reads
do not trigger this recovery step. Short explanation follow-ups retain that smaller tool set until the user
changes topic. Requests to build recipes or provide process guidance retain the
broader tools. Context exhaustion returns a normal, persisted
assistant explanation with recovery steps and preserves already measured usage,
rather than leaving only a failed user message.

`chatbot_usage_events` records request id, user id, environment label, model,
status, provider-call count, token totals, provider request IDs, and timing.
Hourly/daily windows aggregate those values for audit; they are not an
ordinary per-user rate quota. A completed visible response also has a
generation record with provider/model/status/latency. Server operational logs
record request/user identifiers and token totals, not prompts, transcripts,
keys, or raw tool data.

## Prompt credits and ledger

Credits are whole integers; 1,000 credits represent one US dollar of face
value. The immutable `credit_ledger_entries` table is the balance source of
truth, protected from update/delete by a database trigger. Purchases, grants,
reservations, settlements, reversals, refunds, and signed adjustments are
separate entries with operation/idempotency keys. Balance is the ledger sum.

Before any provider request, the route chooses effective-dated OpenAI model
pricing and fee-policy rows at request start, writes a negative reservation,
and writes a reserved usage event. The maximum hold is a 67-credit bounded
preauthorization (including the first-thread title allowance); the UI warns
below 100 credits and blocks new sends below 67. This is a hold, not the final
price. The route fails before provider work if the account cannot cover it or
is payment restricted.

After the turn, the server aggregates uncached input, cached input, and output
tokens across every provider call, including title generation. It prices the
aggregate once with the selected immutable pricing version and the then-active
fee policy, settles the unused portion of the hold, and records provider cost
in picodollars. The current fee policy is versioned, has a 75% markup, no
fixed fee, and a one-credit minimum for every provider-backed turn. A fully
deterministic turn is answered before reservation and has no charge. Because
the hold is intentionally capped, a costly bounded turn can settle to a
negative balance; the next provider turn remains blocked until recovery.
Conversation-title generation is best effort: once the main answer succeeds,
an auxiliary title-provider failure is recorded and logged but cannot discard
the answer. Any uncheckpointed cost from that failed auxiliary call is absorbed
by the platform.

Before every provider dispatch, the route atomically increments a durable
attempt count. Failures before that increment safely reverse the reservation
and complete usage as failed. After each successful provider completion, the
route checkpoints cumulative token usage and its completed-call count before
attempting another tool or title call. If any dispatch lacks a durable usage
checkpoint, the reservation remains held for repair rather than settling only
the earlier calls or being guessed as zero work. When every dispatch is
checkpointed, a later step failure settles that known usage with the original
pricing snapshot and records the turn as failed. If a request disconnects or a
process dies, the five-minute reconciler settles a fully checkpointed
reservation, reverses an explicitly unattempted reservation, repairs usage rows
whose ledger operation is already final, and marks stale pending messages
failed after the grace period. An uncertain dispatch remains held during a
24-hour provider-recovery window. After that bounded window, the reconciler
settles any earlier checkpointed calls or reverses the reservation when no
usage was checkpointed; the platform absorbs any provider cost that could not
be durably measured. This prevents an indeterminate provider result from
locking a customer's balance forever. Settlement/reversal operations are
idempotent; the maintenance route tolerates a concurrently finishing request.

## Stripe credit-purchase architecture

Stripe is wired for one-time fixed prompt-credit packs, but paid purchase is
separately gated. Checkout is available only when the explicit purchase flag
is true **and** server-only Stripe secret/webhook configuration is present.
Provider credentials alone do not expose purchase controls. The initial packs
are 5,000/$5, 10,000/$10, and 25,000/$25 (USD); the browser submits only a
pack id and the server derives price, credits, currency, URLs, metadata, and
idempotency key.

The success redirect is not fulfillment. The webhook route verifies Stripe’s
raw request-body signature, validates a paid payment-mode Checkout Session
against its local pending checkout, deduplicates the event identity, and then
appends one purchase ledger entry transactionally. It also handles terminal
Checkout failure/expiry. Raw webhook payloads are deliberately not stored;
only event identity/type and the minimal verified fields needed for recovery
are retained.

Succeeded refunds reconcile proportionally against the original pack and
append negative refund entries where safe. A refund or dispute received before
Checkout fulfillment is durably deferred and replayed once the payment-intent
mapping exists. Unreconcilable, overspent, or disputed payment cases create a
review record and restrict new chat spend/Checkout. Administrators resolve a
case with a required note and optional signed adjustment; chat can be released
only when all review-required cases are resolved and the balance is
non-negative. Refund processing is automatic when safely reconcilable;
disputes are intentionally operator-reviewed.

Subscriptions, premium tiers, recurring billing, discounts, tax policy,
customer self-service refunds, and non-Stripe payment methods are not live
features. Treat Stripe test-mode validation and the launch checklist as a
precondition before enabling paid purchases in any live environment.

## Administration and reporting

Admin-only operations are divided between **Chat access and credits** and
**Chat operations**:

- set rollout mode; grant/revoke an active user’s beta access;
- issue an arbitrary positive beta-credit grant without changing access;
- inspect recent refund/dispute recovery records and resolve a review case with
  a documented note, signed adjustment, and deliberate release request; and
- view operational usage/cost reporting.

The usage dashboard defaults to a 30-day, half-open UTC range and supports
date range, environment substring, model substring, status, user identity
search, and paginated user rows. It reports request/completed/failed/pending
counts, unpriced completions, provider calls/tokens, charged credits, provider
cost, credit-equivalent value, estimated spread, daily totals, model/provider
totals, eligible/active-user counts, current wallet balance, current access
state, payment restrictions, and pending recovery count. Time filtering is by
usage-event creation time; charge/cost totals are joined from the final ledger
operation. It intentionally does not return transcripts, provider prompt
payloads, hidden reasoning, or raw payment webhook bodies.

## Security and operations

- API handlers verify authenticated user ownership or administrator privilege
  at the web boundary; selected recipe/brew IDs are rechecked server-side.
- The provider key, Stripe secret, Stripe webhook secret, and cron secret are
  server-only configuration. Documentation names required variables but never
  contains values. Missing chat/provider, payment, or cron configuration
  fails closed.
- The cron authorization check rejects missing/blank secrets and values such
  as `Bearer undefined`. The five-minute reconciler and daily expiry cleanup
  must be configured in the deployed web project.
- The request path uses message/content/context/provider/tool/token bounds,
  one-in-flight-turn enforcement, credit preauthorization, payment
  restrictions, idempotency keys, immutable accounting, and provider-error
  redaction to contain spend, retries, and data exposure.
- Chat transcript retention is separate from billing/accounting evidence. The
  exact non-transcript operational-retention policy still needs an approved
  implementation before claiming a deletion schedule.

For deployment details, use
[the chatbot beta and paid-credit launch checklist](chatbot-release-checklist.md).
For API shape/change process, use
[the shared API contract document](../../developer/api-contract.md).

## Testing and validation

Deterministic tests cover chat-domain/credit arithmetic, recipe workflows and
agent policy, wiki retrieval restrictions, API schemas, web route/service
behavior, concurrency, persistence, and billing/Stripe ordering. A behavior
found in a validation session must receive a deterministic regression test
before a fix is treated as complete. Safe unit/type/lint/API-contract checks
are not paid provider validations.

`docs/archive/qa/chatbot-validation-prompts.md` is the current scenario suite. A real-model
validation run or batch requires explicit approval first, including the model and
expected number of turns/spend; do not infer that approval from permission to
run local tests. Validation transcripts and dated reports document observed
historical runs. They may name Fireworks, browser-only persistence, or a model
that is no longer active, so they cannot override this document or current
code.

The [#454 orchestration audit](hosted-chatbot-orchestration-audit.md) records
retained layers, policy consolidation, selected-context completeness, scenario
coverage and the limits of before/after evidence. No response-quality or
real-model evaluation success is implied by deterministic checks.

## Explicit future work

The following are not implemented and must not be presented as current
behavior:

- subscriptions, premium plans, recurring allowances, discounts, and broader
  commerce/tax decisions;
- user image analysis, attachment storage, vision prompts, or image-derived
  recipe data;
- public/free anonymous chat, public recipe browsing through the assistant,
  and broad external integrations;
- end-user or administrator multi-model selection and automatic model
  failover;
- a dedicated mobile-native chat experience beyond the current responsive web
  UI; and
- an approved cleanup/retention policy and job for non-transcript usage,
  ledger, checkout, and payment-recovery data.

Future work must preserve the reusable domain boundary, server-side ownership
checks, explicit mutation confirmation, provider-cost attribution, and
versioned financial records described above.

### Default minimal orchestration

The model-led loop is the only hosted execution path following the approved
provider comparisons. Guided orchestration and its configuration switch have
been removed; stale `CHATBOT_ORCHESTRATION` values have no effect. The loop uses
the same shared tools and server limits, passes tool arguments without hosted inference/merging,
returns tool results to the model, and preserves its final answer. Authentication,
owner-bound reads, schema/calculation validation, credits and confirmation remain
in force. See [comparison results](chatbot-minimal-hosted-results.md),
[multi-step tests](../qa/chatbot-multistep-evaluation.md), and
[broader evaluation](../qa/chatbot-broader-evaluation.md) for evidence and limitations.
Deployment defaults and remaining environment checks are recorded in
[deployment configuration](chatbot-deployment-configuration.md).

### Shared sensor history

Both clients now advertise compact `summarize_brew_sensor_history` plus raw
`get_brew_sensor_history`, separate from the manual
`get_brew_timeline`. It reads owner-bound, paginated automatic samples with inclusive
date windows. Measured versus device-derived gravity and partial coverage remain
explicit. See [account reads](../mcp/mcp-account-reads.md#automatic-sensor-history) for
bounds, index migration, ownership and verification. Provider-led stability and
comparison behavior still needs a separately approved live retest.
