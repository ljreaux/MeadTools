---
name: meadtools-monthly-release
description: Prepare and coordinate MeadTools monthly releases, including product-specific notes, reviewed main promotion, GitHub Release drafts, automatic opted-in product updates, and no-change months. Use for a MeadTools release checkpoint or release-day follow-up.
---

# MeadTools monthly release

Work from a current MeadTools checkout and follow its AGENTS.md. The release
target is the first Monday of each month; preparation is the preceding Friday.
Preparation runs at 9:00 a.m. America/Chicago; Monday follow-up runs at 10:00 a.m.
The GitHub monthly gate opens from 9:15 a.m. until noon on that Monday. A date never justifies
publishing unready work. Track rollout in
[issue #413](https://github.com/ljreaux/MeadTools/issues/413).

## Check the live controls

Inspect the current `main` ruleset, repository auto-merge setting, and
workflows before treating any gate as enforced. The repository contains a
release-note/bug-only PR check and a timed `monthly-release-gate`, but they
protect `main` only after both are made required and native auto-merge is
enabled. Follow [the gate procedure](../../../docs/maintainer/monthly-release-gate.md).
Do not arm a PR or imply an automatic merge while those settings are absent.

The public archive is `/release-notes`; new dated entries are English source
strings in `packages/i18n/locales/en/default.json` under
`releaseNotes.entries`, with shipped products separated. Run
`npm run release-notes:check`. German translations follow the repository's
Weblate review process. `npm run release:drafts -- YYYY-MM-DD` prepares a local
GitHub Release draft from a dated entry. The production cron composes one
product-update email from the published entry after its date, with separate
sections for shipped products. Read [the authoring guide](../../../docs/maintainer/monthly-release-notes.md)
when editing notes.

Signed-in accounts have one default-off product-update choice, a one-time
prompt, account control, and a signed unsubscribe link. An authenticated Vercel
cron runs on production every five minutes, sending small batches from the
published dated website entry. It needs a verified postal address in
`apps/web/lib/product-update-email.ts` before sending. The cron skips a
no-change month, future entries, and Mobile preview-only progress. It records
only the last release date claimed on each user; do not infer consent from
brew, recipe, or chat settings. See [the email procedure](../../../docs/maintainer/monthly-release-emails.md).

Every push to `main` starts the production Mobile EAS workflow, and its first
job stops it unless the merged PR has `build-mobile-production`. The label means
a reviewed **run** decision and starts the build on merge; absence means
**skip**.
`skip-mobile-check` is a separate quality CI override and cannot be on an
armed release PR.

## Friday preparation

Compare the candidate head with the last production release or verified
baseline. Record the exact `main...preview` range, both SHAs, relevant PRs,
and include/defer/no-change decisions for Web, Mobile, Chat, and API. Check
deployed behavior, feature availability, migration readiness, and store status
before describing a change as shipped. Web is not the default product.

Follow [documentation verification](../../../docs/maintainer/release-review.md).
Compare the last deployed baseline with the candidate. Read the Verify MeadTools
Docs CI summary or run `npm run docs:check` and `npm run docs:review -- BASE HEAD`
from the candidate checkout. Check actual changes against user, developer and
maintainer docs, including unmatched paths, access limits and availability.
Record evidence and resolve gaps in preview before approval. A green build alone
does not verify accuracy. If evidence is missing, report the blocker. Repeat for
the exact main base and final preview head after preparation merges. Include the
findings and one Docs verified line in the promotion PR only after the review.

Prepare internal product notes in `docs/releases/YYYY-MM.json`, GitHub Release
draft text, and a record copied from [the monthly template](../../../docs/releases/monthly-record-template.md).
Use the product-note JSON shape in the authoring guide; do not put unverified
dated entries in public locale files. Merge the internal notes into `preview`
through a reviewed preparation PR before final release-SHA approval. Note features, improvements,
fixes, and limitations with links to source PRs. Never publish a future or
unverified claim. If there is no eligible shipped work, record a no-change
month internally and create no public note, GitHub Release, email batch, or
armed release PR.

For a monthly `preview` → `main` PR, review the whole diff, current CI, and
the exact head/base SHAs. Record these lines in the PR body:

```text
Release-ready head: <full 40-character preview head SHA>
Release-ready base: <full 40-character main base SHA>
Mobile production build: run|skip
Release-note draft: docs/releases/YYYY-MM.json
Docs verified: <full main base SHA>..<full preview head SHA>
```

Use the `build-mobile-production` label exactly when the decision is `run`.
After review and release authorization, add `release-ready` and arm native
auto-merge only when the gate is required. A changed head or base requires a
fresh diff review, updated SHA lines, and fresh approval. At 9:15 a.m. Chicago
on the first Monday, the scheduled workflow checks readiness, exact SHAs,
labels, CI, and auto-merge before opening the gate. A late or failed schedule
needs the documented reviewed same-day retry; never set the status by hand.

## Initial promotion and urgent fixes

For the first full promotion, review all `preview` changes, including Mobile
code. The first Mobile production build may be skipped. Label Mobile progress
as **preview — no production Mobile release**, with no Mobile release email.
The initial main PR can use the changed internal product-note draft with
`initial-release-ready`, as described in the gate procedure. Confirm the
PR has no `build-mobile-production` label if the build is skipped. After the
reviewed initial gate and merge, verify production, then publish a dated public note using the
actual deployment date. Do not repeat it at the next monthly checkpoint.

An urgent bug-only PR may use `bug-fix-only` with a concrete
`Bug-fix rationale:` and `hotfix-ready`. Mixed feature/bug PRs need dated
product notes. Keep urgent fixes in the next monthly summary without a
duplicate announcement. Verify required checks and bypass actors on `main`.

## Monday follow-up

Check the documentation verification still covers the exact approved range.
After deployment, verify the Docs revision, changed guides, section links,
search and API reference. Record omissions or deployment failures.

At 10:00 a.m. Chicago, inspect the actual gate run and verify
the intended SHA merged. If blocked, leave `main` unchanged and report the
specific blocker. Verify each selected deployment or store rollout before
requesting publication approval for notes or a GitHub Release. Code-promotion
approval alone does not authorize publication, which triggers email. For a
reviewed `run` decision, verify the merge started one production EAS run for the
exact merged SHA. Dispatch it by hand only if that run is missing or failed. A
skipped Mobile build makes no new Mobile availability claim.

After separate publication approval, use the reviewed manual `publication` mode
from the gate procedure for a publication-only `preview` → `main` PR, including
after noon. Require the complete exact head/base diff, Mobile skip, valid dated
notes, `release-ready` plus `publication-ready`, explicit post-deployment approval
in the PR body, green checks/reviews, and native auto-merge. Workflow/code changes
cannot use this mode. If `preview` already holds unreleased work, publish from a
`release/publication-YYYY-MM-DD` branch cut from live `main` (date matching the
PR's `Publication date`), then reconcile `main` into `preview` by reviewed PR. Policy rollout uses the separate reviewed manual `policy` path with its explicit
file allowlist, exact-SHA approval, `policy-ready`, and all required checks.
Policy approval never authorizes publication; never use a bug-only exemption or bypass.

Publishing a dated entry to production automatically starts the opted-in email
batch when the postal address and existing sender configuration are present.
Verify the entry and its product scope before it reaches production. The cron
claims each user before SMTP so a failure is not retried automatically; inspect
aggregate failures in logs and avoid resending to uncertain recipients. Record
links and outcomes for website notes, GitHub Release, Mobile build, and the
combined email. If nothing shipped,
record the no-change decision and send no announcement.

The existing cloud jobs execute this procedure with connected GitHub tools;
see [job setup and access evidence](../../../docs/maintainer/release-jobs.md).
Read the current skill from `preview`; a cloud run does not inherit a local
checkout. Report missing capabilities explicitly. Preparation requires Larry
Reaux’s exact-SHA approval before arming auto-merge. Publication requires
separate approval. Keep a blocked or delayed run visible without bypassing
checks; the first live monthly cycle remains to be verified.
