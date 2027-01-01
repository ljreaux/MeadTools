# Past records

Test runs, experiments, plans and release records are kept in Git but left out of these docs and their search. They explain why something was decided. They don’t describe how it works today. If one conflicts with a current page or the code, the current page and the code win.

| Folder | What’s there |
| --- | --- |
| [docs/plans/](../plans/) | Plans for work in progress. Move a plan to the archive when it’s done. |
| [docs/releases/](../releases/) | Monthly release records: drafts, what was approved, held back or shipped |
| [docs/archive/plans/](../archive/plans/) | Finished plans. Check the code for what was actually built. |
| [docs/archive/chat/](../archive/chat/), [mcp/](../archive/mcp/), [bjcp/](../archive/bjcp/), [billing/](../archive/billing/) | Earlier design write-ups, launch checklists and model comparisons for those features |
| [docs/archive/mobile/](../archive/mobile/) | Device test runs for mobile features |
| [docs/archive/engineering/](../archive/engineering/) | Design alternatives, migrations, incident records and build comparisons |
| [docs/archive/reviews/](../archive/reviews/) | Audit findings |
| [docs/archive/qa/](../archive/qa/) | Prompt sets for real-model chat evaluations. Runs need approval first, since they cost money. |

What users were told is on [meadtools.com/release-notes](https://meadtools.com/release-notes).

## Finishing a plan

When a plan is done, move what users do into a guide and the rules contributors need into a developer page. Then move the plan to `docs/archive/plans/`. Anything not finished goes in an issue, not the plan.

## Archiving a page

When a reader page stops being true, update it. Archive it only if it records something worth keeping, like a decision or an incident. Move it into `docs/archive/` with `git mv`, remove it from `docs/handbook/catalog.mjs` and fix the links `npm run docs:check` reports. Archived files are never edited to stay current.
