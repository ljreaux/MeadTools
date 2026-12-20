# BJCP 2026 PR readiness

Verification date: December 3, 2026. Issue: [#620](https://github.com/ljreaux/MeadTools/issues/620).
Target branch: `preview`. Prepared for feature pull request review.

The shared classifier, versioned catalog, public HTTP/MCP adapters and limited
anonymous helper chat are implemented. The separately maintained helper was
tested through its real browser UI. No hosted database or environment settings
were changed during preparation.

## Checks completed

- Full workspace test command: 1,052 tests, zero failures.
- All workspace typechecks and package-boundary checks pass.
- Production Next.js build passes with Preview environment behavior. The
  existing development server remains available; no migration deploy command
  was run against its normal database.
- Contract/OpenAPI generation and 79 API contract tests pass. The generated
  OpenAPI adds six BJCP paths without removing or semantically changing existing
  path operations. Generated types contain the additive BJCP contracts.
- ERD consistency check passes: 77 tables, 88 relationships, nine views.
- Native `prisma migrate deploy` rehearsals pass on disposable PostgreSQL 16
  for fresh-ref Preview, direct Production, and Production through Preview
  migration histories. Journal completion and repeat deployment are checked.
  Legacy ingredient data and historical pricing remain unchanged; curated
  classifications, constraints, RLS and direct-grant revocation pass.
- Fake-provider route fixtures verify the session contract, classification and
  explanation accounting, full reservation, replay, quotas and disable behavior.
- All 32 changed web source files lint with zero errors or warnings. Full web
  lint finds one error in the unchanged packaging panel at
  `apps/web/components/brews/stages/PackagedStagePanel.tsx:142`
  (`react-hooks/purity`, `Date.now()`), plus 103 warnings. That baseline issue is
  outside this change and remains visible rather than being suppressed.

The rehearsal pins freshly fetched refs: Preview `f74f34a9`, Production
`a4e0bd6f`. It does not audit hosted schema drift or prove a future deployment
has applied the migration. Confirm real deployment logs at each rollout stage.

## Browser evidence and remaining model limitation

The latest three-message raspberry Polish check used the real helper and
`gpt-6-luna`, medium reasoning, rules `2026.8`. It asked one mature-character
clarification, then returned qualified M4C on both follow-ups, with the correct
official HTML links. The check cost USD 0.00166875 and used exactly its approved
three messages, without reruns. Previous browser batches verified the pear,
cinnamon and cheesecake flows and exposed intermittent extraction rejection
and a false Polish conflict. A passing repeat does not establish that an
intermittent issue is fixed. Precise supplied-conflict diagnostics are now
available in both structured results and deterministic answers.

The final-version full 50-prompt live suite has not been rerun. Offline tests
use reviewed facts and fake providers; they do not certify model extraction
accuracy. No paid evaluation allowance remains open.

## Rollout requirements

See [the rollout checklist](../bjcp/bjcp-rollout.md). Configure the four required
BJCP variables (the abuse secret also protects deterministic classification),
optionally override the model, and verify both migrations applied. The follow-up
migration enables the database override and changes its default to true, so
`BJCP_CHAT_ENABLED=true` controls normal activation without a second manual step. The
approved deployed helper origin is
`https://bjcp-mead-style-helper.netlify.app`; other preview origins require an
explicit decision. The environment flag defaults chat off; a later emergency
database shutoff survives redeployment and reseeding. Hosted chat needs no new
provider settings; remove or increase an existing 60000-character context
override to use the new 160000 default.
