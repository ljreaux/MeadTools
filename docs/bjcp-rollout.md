# BJCP 2026 rollout (#620)

The feature PR targets `preview`. Promote to production through the normal
reviewed release. Normal activation uses environment configuration; each
environment also has an immediate database emergency override. This document does not authorize deployment, database
activation, key creation or paid model tests.

## MeadTools environment configuration

Configure these on the MeadTools backend in the intended Vercel environment.
Keep secret values in private environment settings, never Git or the helper.

| Variable | Required configuration |
| --- | --- |
| `BJCP_OPENAI_API_KEY` | Dedicated helper OpenAI key. Required only when enabling anonymous chat; no fallback to the hosted account chatbot key. Renew the expiring test key before relying on it for ongoing service. |
| `BJCP_CHAT_ENABLED` | `true` to enable anonymous chat after migration and verification; absent or `false` keeps it off. |
| `BJCP_CHAT_ALLOWED_ORIGINS` | For the current deployed helper: `https://bjcp-mead-style-helper.netlify.app`. Comma-separated exact origins if more are explicitly approved. No paths, trailing slashes, wildcards or automatically trusted preview URLs. |
| `BJCP_CHAT_ABUSE_SECRET` | Independent stable random secret of at least 32 characters. Required for the rate-limited deterministic classify endpoint as well as anonymous chat, even when chat is off. Share it across instances of the same environment; use separate values for preview and production. Keep it stable when renewing the OpenAI key. |
| `BJCP_OPENAI_MODEL` | Optional. Defaults to `gpt-6-luna` with medium reasoning. No override is needed for this PR. A different model requires a reviewed pricing row. |

Use only explicitly approved local origins in Development. The verified local
helper origin is `http://localhost:5173`. The maintainer-confirmed deployed
helper is `https://bjcp-mead-style-helper.netlify.app`. An API origin and a helper
origin are different settings. Approve any separate Netlify preview origin
explicitly when it is known. Origin checking restricts browser clients, but
does not authenticate a caller that can construct HTTP headers. Session/IP
quotas, bounded requests and spending caps remain necessary.

The hosted account chatbot keeps its existing key and model. Its default
`CHATBOT_MAX_PROVIDER_INPUT_CHARACTERS` increases from 60000 to 160000. If an
environment already sets this variable to 60000, remove that override or update
it to 160000 to use the increased allowance. Otherwise no hosted-chat env
change is required. The 32-message persisted-history window is a code default.

Existing database connection settings and the existing maintenance cron remain
in use; this PR adds no new connection string or cron secret.

## Helper frontend configuration

The selected destination is `https://style-help.meadtools.com`, served by a
separate Vercel project. The Netlify URL remains the current origin until
cutover is verified. Follow [the migration checklist](bjcp-helper-migration.md)
for independent builds, origin approval, saved forms, redirects and rollback.

The helper in `apps/bjcp-helper` uses public `VITE_MEADTOOLS_API_URL`, set to
the backend origin without `/api`. Local testing uses `http://localhost:3000`.
Preview testing must target the intended MeadTools preview; production uses
the production backend. The matching helper origin must be approved by that
backend. No provider key or abuse secret belongs in the helper bundle.

## Migration and deployment sequence

1. Deploy the reviewed migrations
   `20261202220000_add_bjcp_classification_and_chat` and
   `20261204053600_enable_bjcp_chat_control_by_default` through the existing Vercel
   build, which runs `prisma migrate deploy` before generating Prisma and
   building Next.js. Use the environment's existing direct database connection.
   Do not run `db:push` or a local reset against a shared database.
2. Confirm deployment logs show successful migration application and a healthy
   application. The additive migration preserves the old ingredient table and
   2015 classifications, creates five server-only tables, backfills reviewed
   2026 classifications and adds the helper model's pricing version. Unknown or
   renamed catalog identities remain unreviewed instead of being guessed. The
   follow-up changes the database override's default to true and enables its
   existing row once; the original published migration is unchanged.
3. Configure `BJCP_CHAT_ABUSE_SECRET`, then verify catalog/style endpoints and
   deterministic classification first. Classification uses its own IP rate
   limit, so it needs the abuse secret even while paid chat remains off. Catalog
   and style reads need no provider configuration.
4. Set the chat environment variables and `BJCP_CHAT_ENABLED=true` in the
   intended environment. With both migrations applied, that is sufficient for
   normal activation: no manual database-enable step is needed. Missing secrets,
   origins or reviewed pricing fail closed. Deploy again after changing Vercel
   environment configuration so the intended deployment receives the values.
   An environment previously stopped with the emergency database override
   remains stopped until an operator deliberately restores it.
5. Test the helper UI against Preview, including links, two follow-ups, quota
   errors and unavailable-service behavior. Automated real-provider checks need
   fresh approval naming model, user turns and spend; no standing evaluation
   allowance is included in this PR.
6. Configure Production deliberately when promoting the feature. With the
   migrations applied, its `BJCP_CHAT_ENABLED` variable controls activation;
   Preview configuration does not change the Production environment.

To stop anonymous calls immediately, set the relevant environment's database
row to `enabled = false`; it is checked before each model dispatch. The
environment variable still defaults to off. Future deploys and reseeding do not
clear an emergency stop. The deterministic helper remains available. An older application revision can
coexist with the additive tables; leave them in place during application
rollback. Do not reverse the migration by deleting classifications or ledgers.

## Migration evidence and limits

`node apps/web/scripts/verify-bjcp-migrations.mjs` uses a disposable PostgreSQL
16 instance and fresh `origin/preview` / `origin/main` migration histories.
It runs the actual `prisma migrate deploy` command for:

- Preview history plus the feature migration.
- Production history plus the feature migration directly.
- Production history through pending Preview migrations, then the feature.

Each path applies the original migration before the follow-up, verifies the
existing row becomes enabled, checks the new-row default, then verifies Prisma's
completed migration journal and a repeat deploy with no pending migrations.
An emergency-disabled row stays disabled on repeat deployment and reseeding.
It also checks unchanged legacy ingredient data and
historical model prices, all reviewed catalog rows, unknown/renamed identities,
constraints, RLS and revoked direct grants. Fake-provider HTTP checks exercise
sessions, both classification/explanation usage accounting, full worst-case
reservation, replay, quotas, disable behavior and cleanup.

These checks do not contact shared databases or run paid model calls. They
prove compatibility with the committed migration histories, not the absence of
manual schema drift in a hosted database. Confirm the first real Preview and
Production deployment logs before considering those environments migrated.
