# Scheduled release jobs

Two scheduled ChatGPT agent tasks run the monthly release. Each follows the [release skill](../../.agents/skills/meadtools-monthly-release/SKILL.md) and works through connected GitHub tools. They prepare and check the release. They never approve it: Larry approves, and the [gate](monthly-release-gate.md) decides when the PR merges.

| Job | Runs (America/Chicago) |
| --- | --- |
| Monthly release preparation | 9:00 a.m. on the Friday before the first Monday |
| Monthly release follow-up | 10:00 a.m. on the first Monday |

The Friday can fall in the previous month. Edit these tasks rather than creating new ones, and check the saved recurrence itself, not just the list label.

## Preparation (Friday)

The agent:

1. Reads `AGENTS.md` and the release skill on `preview`.
2. Reviews the `main` → `preview` diff and the PRs in it, and checks what’s actually available in each product.
3. Writes `docs/releases/YYYY-MM.json` ([release notes](monthly-release-notes.md)) and the month’s record from [the template](../releases/monthly-record-template.md), and opens a PR to `preview` for them.
4. Runs the [docs review](release-review.md) and attaches the findings.
5. Opens a draft promotion PR with the SHA lines, the note-draft path and a mobile decision, which defaults to `skip`.
6. Asks Larry to approve the notes, scope, SHAs and PR.

Once Larry approves, the agent rechecks everything, marks the PR ready, adds `release-ready` and enables auto-merge. A new commit, including a Weblate one, means review and approval start over. If nothing is eligible, it writes a no-change record and opens no PR.

Approving the code promotion doesn’t approve publishing notes, a GitHub Release or email.

## Follow-up (Monday)

The agent checks the gate run, the merge, the deploy and a few smoke tests, then records what happened or exactly what blocked it. A late workflow or deploy is still pending, not a success. It never retries a blocked merge or works around the noon close.

After the deploy is verified, it prepares the public notes and GitHub Release text and asks for publication approval. Then it follows [the publication steps](monthly-release-gate.md#post-deployment-publication) and checks the email counts.

## If a job can’t do something

It reports the specific missing tool, permission or context. It never claims it ran a step it couldn’t, reads credentials or runs paid model evaluations. To test a job’s access, temporarily swap in a read-only prompt, then restore the original and check it saved.
