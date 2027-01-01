# Monthly release gate

`main` is production. Work collects on `preview` all month, and once a month a `preview` → `main` PR promotes it. That PR can only merge when the required `monthly-release-gate` status is green. The status is set by `.github/workflows/monthly-release-window.yml`, which runs `scripts/monthly-release-window.mjs` from the default branch.

The [release skill](../../.agents/skills/meadtools-monthly-release/SKILL.md) coordinates the steps below. It can’t bypass the gate.

## The monthly timeline

| When                            | What happens                                                                                                                                                                             |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| During the month                | Feature PRs merge to `preview` with their docs and English strings. Weblate adds German.                                                                                                 |
| The Friday before               | Write the internal note draft `docs/releases/YYYY-MM.json` ([notes](monthly-release-notes.md)), [review the docs](release-review.md) and merge both to `preview`. Open the promotion PR. |
| Before Monday                   | Review the full diff and CI. Larry approves the exact head and base. Fill in the PR body, add labels, enable auto-merge.                                                                 |
| First Monday, 9:15 a.m. Chicago | The scheduled run checks the PR. If everything is ready, it sets the gate to success and auto-merge promotes the release.                                                                |
| First Monday, noon Chicago      | The close run revokes any monthly success that hasn’t merged.                                                                                                                            |
| After deploy                    | Verify production, then publish notes through a [publication PR](#post-deployment-publication).                                                                                          |

GitHub schedules can run late. The script checks the actual Chicago time and only opens between 9:15 a.m. and noon. If the scheduled run was blocked, fix the problem and run the workflow manually with `mode=monthly` the same Monday before noon. A month with nothing to release has no PR and opens nothing.

## The promotion PR

The PR must be open, not a draft, from `preview` in this repository, targeting `main`. Its body needs these lines, with full 40-character lowercase SHAs:

```text
Release-ready head: <preview head SHA>
Release-ready base: <main base SHA>
Mobile production build: skip
Release-note draft: docs/releases/YYYY-MM.json
Docs verified: <main base SHA>..<preview head SHA>
```

Labels:

- `release-ready`, added after review and Larry’s approval of that exact head and base. Where GitHub doesn’t require a review, this label plus the approval recorded in the release record is the authorization.
- `build-mobile-production` if and only if the body says `Mobile production build: run`. Merging a PR with this label starts the EAS production workflow, which builds when native code changed and otherwise publishes an over-the-air update. Without it, the workflow stops at its first job. Add or remove the label before the merge.
  `run` approves the production workflow, not a store release: new builds go to TestFlight and Play internal testing, and releasing them publicly is a separate step in each console. When a build is only for testers, use `run` with the label, add a line to the PR body saying so, and leave Mobile out of the release notes and subscriber email.
- Never `skip-web-check` or `skip-mobile-check`.

Then enable native GitHub auto-merge.

Any new commit on `preview`, or a change to `main`, invalidates the approval. Review the new diff, update both SHA lines and the `Docs verified` line, and get approval again.

## What the gate checks

Every PR event (opened, edited, labeled, new commits, reviews) resets the status to pending. When the scheduled run fires in the window, it checks that:

- the head and base in the body match the PR as it is now, compared against the live `main` ref
- the labels match the body (release-ready, Mobile decision, no skip labels)
- there is exactly one `Docs verified` line for the current base and head, and **Verify MeadTools Docs** passed
- the release-note check passed and all other visible checks are green, including Vercel
- GitHub’s review decision allows merging
- auto-merge is enabled
- only one monthly candidate is armed. If there are more, all are closed.

It doesn’t wait for the Expo preview build, which can queue for a long time on the free tier. Quality CI still checks mobile code.

If any check fails or CI is still running, the gate stays closed. Repeated runs don’t write duplicate statuses, and runs are serialized. A push to `main` closes any unmerged monthly success so an old base can’t stay armed.

## Other modes

Run these with **Actions → Monthly release window → Run workflow** on the default branch, giving the PR number and the exact approved head SHA. Each one checks the same SHA lines, labels, CI and reviews as the monthly mode, plus its own rules.

| Mode          | For                                                 | Branch                                        | Extra labels                   | Extra body lines                                |
| ------------- | --------------------------------------------------- | --------------------------------------------- | ------------------------------ | ----------------------------------------------- |
| `close`       | Closing the gate by hand. It never opens anything.  | —                                             | —                              | —                                               |
| `hotfix`      | An urgent bug fix outside the monthly window        | Any same-repository branch                    | `hotfix-ready`, `bug-fix-only` | `Bug-fix rationale:` with a concrete reason     |
| `publication` | Publishing release notes after deploy               | `preview` or `release/publication-YYYY-MM-DD` | `publication-ready`            | `Publication date:` and `Publication approval:` |
| `policy`      | Changing the release process itself                 | `release/policy-*`                            | `policy-ready`                 | `Policy approval:`                              |
| `initial`     | The first full promotion before the monthly cadence | `preview`                                     | `initial-release-ready`        | —                                               |

Hotfix, publication and policy PRs skip the mobile quality job, since their diffs can’t contain a mobile release. Web, API and Vercel checks still apply. Feature work never qualifies as a hotfix. Mention a hotfix in the next monthly summary, without a separate email or GitHub announcement.

Close runs and the noon close keep valid hotfix, initial and publication approvals. Only unmerged monthly successes are revoked.

## Post-deployment publication

Publishing the dated release entry sends the [product-update email](monthly-release-emails.md), so it only happens after production is verified and Larry approves publication separately. It can run any time, not just in the Monday window.

The diff may contain only:

- one new dated entry under `releaseNotes.entries` in the English locale, not dated in the future in Chicago
- the matching German entry from reviewed Weblate work
- `docs/releases/YYYY-MM.md` for that month

Anything else is rejected: code, workflows, config, the internal JSON draft, other locale keys, changes to existing entries, deletions and renames.

1. Use `preview` as the head. If `preview` already has unreleased work, branch `release/publication-YYYY-MM-DD` from the live `main` instead, using the publication date.
2. The head must contain the current `main` (zero commits behind), so the diff you review is what merges.
3. Add the usual head, base and `Mobile production build: skip` lines, plus:

   ```text
   Publication date: YYYY-MM-DD
   Publication approval: Larry Reaux approved publication after production verification.
   ```

4. Add `release-ready` and `publication-ready`. Leave out `build-mobile-production`, the skip labels, `bug-fix-only`, `hotfix-ready` and `initial-release-ready`. Enable auto-merge.
5. Run the workflow with `mode=publication`, the PR number and the head SHA.

After a `release/publication-*` branch merges, bring `main` back into `preview` with a normal PR so the entry isn’t lost at the next promotion.

## Changing the release policy

Changes to the gate itself (its scripts, workflows, the release skill and these release docs) normally ship with the monthly promotion. To get one onto `main` between releases, use `mode=policy`. `scripts/release-policy.mjs` lists the files allowed. A policy PR may only add or modify files on that list.

1. Merge the change to `preview` through a normal PR and check it there.
2. Open a `release/policy-*` branch to `main` containing only the policy files.
3. Add the SHA lines, `Mobile production build: skip`, and after Larry approves that exact pair:

   ```text
   Policy approval: Larry Reaux approved this workflow policy change.
   ```

4. Add `release-ready` and `policy-ready`, with no other release labels. Enable auto-merge and run `mode=policy`.

Policy approval never covers publication, and publication approval never covers policy. After a policy merge, bring `main` back into `preview` if needed so the next promotion’s diff stays clean.

## Repository settings

The process only enforces anything if `main`’s ruleset requires both **Release notes or reviewed bug fix** and **monthly-release-gate**, and native auto-merge is enabled. Before arming a release, check the live ruleset, its bypass actors and who can add the readiness labels and dispatch the workflow. Never add a bypass to get a release through. Only run the workflow from the default branch, never from a PR’s copy of the script.

## When something goes wrong

- **Deploy failed:** stop publication. Record the deployed and previous SHAs and whether the previous version can run against the current schema. Get approval for a specific rollback or fix.
- **Urgent correction:** use a hotfix. Never force-push `main`, rewrite a published tag, delete a migration or roll code back across an incompatible schema. If rolling back isn’t safe, ship a forward fix.
- **Published notes are wrong:** add a visible correction. Don’t rewrite published history.
- **Email result unclear:** see [Product-update email](monthly-release-emails.md). Don’t resend.

Larry approves scope, SHAs, notes and the mobile build decision. The release agent prepares the record in `docs/releases/YYYY-MM.md` from the [template](../releases/monthly-record-template.md). The production tag is `release-YYYY-MM-DD` for the verified date.

## Tests

`npm run test:workflows` covers the gate with mocked GitHub calls and clocks: early and late runs, daylight saving, stale SHAs, failing or pending CI, required reviews, multiple candidates, changes during a run, repeated runs and preserved hotfix approvals.
