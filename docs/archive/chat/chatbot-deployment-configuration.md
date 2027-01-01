# Hosted deployment configuration

The intended code default is GPT-5.6 Luna, medium reasoning, minimal orchestration,
twelve tool calls, fourteen provider calls and 100,000 cumulative provider tokens per turn. Authentication, account ownership,
schema validation, unsaved drafts and explicit mutation confirmation
are unchanged. The approved minimal-mode model comparisons support this choice;
sensor history and the remaining evaluation findings do not block this configuration
change. This change does not itself deploy or enable chat in another environment.

`CHATBOT_OPENAI_MODEL` still deliberately overrides the model, with surrounding
whitespace trimmed. An absent/blank override uses Luna. Guided orchestration,
its policy, argument rewriting, forced sequences and answer replacement are
removed. `CHATBOT_ORCHESTRATION` is no longer read; stale settings cannot restore
the deleted path. `CHATBOT_REASONING_EFFORT=low` remains an intentional override, otherwise
medium is used. These are server settings, not client request fields.

Inspect [the runtime defaults](../../../apps/web/lib/ai/chat-config.ts) and verify
effective limits in the target environment. Defaults include 4,000 output
tokens per call, 8,000 output tokens across the turn and a 160,000-character
provider input limit. Deployment overrides can change these values.

## Pricing and deployment ordering

The insert-only migration
`20261019000000_add_openai_gpt56_luna_credit_pricing` creates the immutable Luna
snapshot, matching runtime billing, seed and pricing-sync registration. It uses
`ON CONFLICT (provider, model, version) DO NOTHING` and does not update historical
rows. The snapshot separately accounts for uncached input, cached input and output;
it does not guarantee future provider pricing. The existing monthly price review
remains applicable.

`apps/web/package.json` runs `prisma migrate deploy` first in `vercel-build`, before
client generation and the application build. A failed migration prevents later
steps. New databases receive the same pricing through seed; existing deployed
databases receive it through this migration. Both new migrations were subsequently applied successfully to a disposable local
PostgreSQL database during PR verification; no main development or remote database
was migrated. Existing explicit model overrides still
require matching active billing prices and an approved evaluation.

## Verify the candidate deployment

1. Record the deployment revision and target. Confirm enablement and reviewed model, reasoning and budget settings without recording secrets.
2. Check migration status for `20261019000000_add_openai_gpt56_luna_credit_pricing` and `20261019010000_index_brew_sensor_history`. Both are committed under [migrations](../../../apps/web/prisma/migrations/). Verify the deployed database separately.
3. Check the effective pricing row for the selected model. Stop on a missing price, unexpected override or failed migration. Use the [release checklist](chatbot-release-checklist.md) for access and recovery checks.

## Deterministic verification

Configuration tests cover the Luna/medium defaults, ignored obsolete
orchestration settings, model overrides, enable/key gates
and bounded limits. Pricing tests bind the migration snapshot to the default model
and runtime rates, check cached billing and verify migration-before-build ordering.
Run `npm test --workspace @meadtools/web` and `npm run test:credit-accounting`.
See the [historical evaluation](chatbot-pr-readiness.md) for prior provider results. New provider runs need explicit approval.
