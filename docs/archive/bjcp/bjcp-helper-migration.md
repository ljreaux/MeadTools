# BJCP helper migration (#631)

> Import and cutover record from December 2026. Deployment observations below describe the tested revision. For the current client check [web navigation](../../../apps/web/lib/navigation.ts), [backend selection](../../../apps/bjcp-helper/src/lib/api.ts) and [rollout checks](bjcp-rollout.md).

## Source and history

Imported tracked files from `ljreaux/bjcp-mead-style-helper` at
`eb5e8b223ec1b6bf835bfb242ce5c2115f3888c1` (Fix 2026 guideline details and improve helper UI).
This source revision includes two local commits after the remote HEAD checked on
December 5, 2026 (`fc30ad1487595d213ef0e1857015f5a486d186c9`):

- `2b3ae338` — Add 2026 mead helper and anonymous BJCP chat.
- `eb5e8b22` — Fix 2026 guideline details and improve helper UI.

The source checkout and its complete Git history remain intact. This is a
snapshot import, not a history rewrite or merge of unrelated roots. Keep the
source repository until those local commits have a durable upstream archive;
importing the files does not publish their original history. No ignored local
configuration, editor files, dependencies, build output, or Bun lockfile was
imported. npm's root lockfile is authoritative here. The helper dependencies
are nested where necessary to preserve existing workspace package versions.

## Shared domain review

The helper uses `@meadtools/bjcp-domain` for the 2026 style-code type and official
style URLs, with a regression check that its display names remain aligned.
The helper's form classifier and entry drafts remain local: they consume complete
form selections, while the shared classifier consumes structured facts, catalog
IDs, sensory prominence, and uncertainty, and can ask clarification questions.
Replacing one with the other would change behavior. Likewise, the helper's
legacy catalog endpoint and bundled fallback differ from the versioned catalog
schema consumed by the shared ingredient resolver. Preserve these adapters and
the 2015 wizard during the move; further consolidation needs explicit parity
coverage.

## Independent Vercel project

The maintainer selected **Vercel** and **style-help.meadtools.com**. Configuration
is prepared in `apps/bjcp-helper/vercel.json`. The separate Vercel project
`meadtools-style-helper` is connected to `ljreaux/MeadTools` with:

| Setting | Value |
| --- | --- |
| Root Directory | `apps/bjcp-helper` |
| Framework | Vite |
| Include source files outside Root Directory | Enabled (workspace domain package and lockfile) |
| Production branch | `main` (normal reviewed monthly release) |
| Install | `cd ../.. && npm ci --legacy-peer-deps` |
| Build | `npm run build` (in helper root) |
| Output | `dist` (relative to helper root) |
| Ignored build step | `cd ../.. && node scripts/app-impact.mjs bjcp-helper` |
| Production `VITE_MEADTOOLS_API_URL` | `https://meadtools.com` |
| Preview `VITE_MEADTOOLS_API_URL` | Intended MeadTools preview backend origin, without `/api` |

The app-local configuration replaces the root Next.js configuration and has no
backend crons or host rewrites. Do not link or retarget the existing web project.
Quality CI validates helper build, lint, typecheck and fake-response regressions
independently of the web job and its skip label. Helper and shared-code changes
are recognized by app-impact rules. Workspace-wide dependency and policy changes
can conservatively rebuild multiple apps.

Only public API configuration belongs in `VITE_` variables. Provider keys and
abuse secrets remain on the existing backend. A deployment preview is not an
approved chat origin automatically. Approve individual testing origins explicitly,
or test fake-response behavior without enabling hosted chat there.

## Cutover checklist (pending)

1. Push the feature branch and open the PR to `preview`. Create the independent
   Vercel project with production branch `main` and deploy the feature branch
   to a Preview URL before merge. Verify that preview, then merge to `preview`
   and release the reviewed code to `main` through the normal flow. The first
   successful Production deployment waits until the helper reaches `main`;
   the existing Netlify site remains live meanwhile.
2. Set the helper's public API URL separately for each intended environment.
3. Add exactly `https://style-help.meadtools.com` to the intended backend's
   `BJCP_CHAT_ALLOWED_ORIGINS`, preserving the existing Netlify origin during
   transition. Redeploy that backend configuration. Do not change provider
   credentials, quotas, or the database emergency switch for this migration.
4. Attach `style-help.meadtools.com` to the new helper project. Use the exact DNS
   record Vercel supplies; do not guess a CNAME target. Verify ownership, issued
   TLS, HTTPS serving, and independent deployment before redirecting old links.
5. Run the manual checks below on the custom origin. Normal automated checks
   use fake chat responses. Any paid live model checks require separate approval
   naming the model and number of turns.
6. Update public helper links and the source repository README to the verified
   custom origin. Leave the old Netlify deployment available for rollback.
7. Stage a temporary Netlify redirect to the new origin. Test with an existing
   shared `#mead=...` link and verify the complete fragment reaches the helper.
   Do not strip or replace the fragment in a redirect Location. Test query/path
   handling too; the helper itself only needs the root path. Make the redirect
   permanent only after validation and a rollback window.

## Saved forms and verification

localStorage is scoped to the origin and **does not transfer** to the new domain.
Before redirecting the old site, tell users to open their saved form there and
use **Copy link**. Keep the complete `#mead=...` fragment while changing only the
origin to `https://style-help.meadtools.com`; open it to import that form on the
new site. The legacy wizard has no cross-origin saved-form migration. Do not
promise automatic localStorage transfer or redirect users before this notice.

Check both 2026 and 2015 tabs, all style suggestions, remote ingredient loading,
bundled fallback/retry, custom ingredients, reload persistence, shared-link
restore, required/optional/allergen copy fields, keyboard use and narrow layout.
Check chat success and follow-ups only with approved model spend; use fake
responses for quota, retry, expiry, unavailable service and origin rejection.
Verify existing shared fragments through the actual Netlify redirect in a
browser, including a form with Unicode and multiple ingredients.

Automated coverage retains the imported classification, persistence/share,
catalog fallback and chat-contract/Markdown regressions. Production HTTPS,
DNS, CORS, clipboard permissions and the actual redirect need deployed checks.

## Rollback

Retain the original Netlify site, source checkout, and approved old chat origin
until cutover is verified. If the new deployment fails, remove the temporary
redirect so the old URL serves the original helper, and point the custom domain
back only to a verified working deployment. Saved forms on either origin remain
there; Copy link can transfer them in either direction. Record the working
Vercel deployment and DNS values privately before changes. Remove the old origin
from backend configuration only after the transition window ends.

## Current verification status

Verified locally on December 5, 2026:

- Clean root-lockfile install (`npm ci --legacy-peer-deps --ignore-scripts`),
  helper typecheck, lint, static production build and 64 helper tests pass.
- Shared BJCP domain: 110 tests pass with fake provider responses.
- Workflow regression rules: 82 tests pass. Shared package boundaries pass.
- Browser at `http://localhost:5173` using the existing local backend: catalog
  loading, pear → 2026 M2A Cyser, required-entry clipboard copy, Copy link,
  Unicode saved-form reload/shared-link restore, and pear → legacy M2E Melomel
  pass. At 390 × 844, the helper fits without horizontal overflow and Tab from
  ingredient search reaches a checkbox. Temporary viewport and helper server
  were restored/stopped after verification.
- No database records were created and no model calls were made.

The build reports an existing Markdown/mermaid chunk above 500 kB and strips
unrecognized pure annotations from Zod dependency comments; these are warnings.
The lockfile preserves all existing package versions (one dependency's dev-only
metadata changes because the helper consumes it at runtime).

The independent Vercel project is configured with production branch `main`,
Node 22, workspace source access, and the helper-specific build settings above.
Preview uses `https://preview.meadtools.com`; Production is configured to use
`https://meadtools.com`.

Feature commit `037154014ba54b8dcd1a2eee95f51045a6a6e6bc` has a verified
[Preview deployment](https://meadtools-style-helper-kmcfwg7mq-larry-reauxs-projects.vercel.app/).
Both editions load the Preview catalog and classify apple as Cyser; required
entry clipboard copy, Copy link, saved-form reload and shared-link restore pass
on HTTPS. The browser retains an apple form on that Preview origin; no database
records were created. Live chat was not sent or verified.

Vercel classified the first API deployment as Production despite an omitted
Preview-default target; it was canceled before completion. The successful
deployment used explicit `staging` (shown as Preview in the dashboard). At that checkpoint no
Production deployment was serving traffic. Keep checking the returned target
when bootstrapping an undeployed project rather than relying on the default.

The custom domain, DNS, backend allowed-origin change, and Netlify redirect have
not been applied. Preview chat needs its exact origin explicitly approved before
integration checks; normal paid-call approval still applies. The actual deployed
redirect, custom-domain HTTPS and allowed-origin behavior remain cutover checks.
