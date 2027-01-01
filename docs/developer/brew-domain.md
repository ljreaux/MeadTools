# Brew domain package

`@meadtools/brew-domain` holds the brew tracker logic that web and mobile share: which stage a brew is in and what it needs, how the timeline is built, what an entry payload looks like, and how a brew relates to its recipe snapshot. It has no React, Prisma or auth code. The web server does the database work and ownership checks, then hands plain data to these functions.

## Modules

| File | What it does |
| --- | --- |
| `projection.ts` | Turns a database-shaped brew into the API’s brew view. Strips private fields (alerts, devices, ownership) and fills defaults. |
| `stage-flow.ts` | The stage order, what each stage requires before moving forward (`stagePrerequisites`) and which warnings it shows |
| `stage-context.ts` | `buildStageContext`, which works out the facts the stage rules check: has OG, has FG, has volume, missing nutrients and so on |
| `stage-panels.ts`, `recipe-stage.ts`, `planned-additions.ts` | The planned ingredients, nutrients and additives shown for each stage, and which are already logged |
| `timeline.ts`, `overview.ts`, `brew-charts.ts` | Timeline grouping, the brew summary and chart series |
| `entry-payload.ts` | Builders for note, reading, volume, addition, packaging and ABV entries, so web and mobile send identical payloads |
| `scaling.ts` | Scaling unlogged secondary ingredients and additives when the measured volume differs from the recipe |
| `stabilizer-plan.ts`, `stabilizer-volume.ts` | Stabilizer amounts from measured volume and ABV, and the extra dose needed after secondary additions |
| `original-gravity.ts`, `yeast.ts` | Suggested OG and yeast entry details |
| `recipe-snapshot.ts`, `recipe-snapshot-diff.ts` | Building and comparing the recipe copy stored on a brew. See [Recipe snapshots](brew-recipe-snapshots.md). |
| `qr.ts`, `links.ts` | Brew URLs and QR codes. See [Brew QR codes](brew-qr-codes.md). |
| `hydrometer*.ts` | Device setup text, link and unlink rules, and reading shapes. See [Hydrometer readings](devices.md). |
| `action-proposal.ts` | Brew actions proposed by the chat assistant |

## Stages

`PLANNED → PRIMARY → SECONDARY → BULK_AGE → PACKAGED → COMPLETE`. The stored stages `STABILIZED` and `BACKSWEETENED` from older brews are displayed as bulk aging.

Moving back is always allowed. Moving forward checks the destination’s prerequisites. A jump from before secondary to secondary or later always checks secondary’s list (OG, FG, current volume and a yeast entry), so skipping stages can’t bypass it. Web and mobile both use `stageChecklist`, so they always agree on what’s missing.

## Adding a brew field

1. Add the column in Prisma and the query in `apps/web/lib/db/brews.ts`.
2. Add it to the projection here, and decide whether public brew views should include it. The projection tests check that private fields never reach the serialized output.
3. Add it to the brew schema in `api-contract` and regenerate. See [Add or change an API route](api-contract.md).
4. Use it in web and mobile.

## Tests

```sh
npm run test:brew-domain
npm run typecheck
```

Several modules are re-exported from `apps/web/lib/` and `apps/web/types/` so older web imports keep working. Import from the package in new code.
