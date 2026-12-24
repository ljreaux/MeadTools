# Running the services

| Service                                | Hosted on                                                                                                       | Deploys from                                                                                                                                                                                                                                   |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web app and API (meadtools.com)        | Vercel                                                                                                          | `main` for production, `preview` for the preview site. Migrations run in the build (`prisma migrate deploy`).                                                                                                                                  |
| Mobile                                 | EAS                                                                                                             | `preview` pushes publish an over-the-air update on the `preview` channel, or start new preview builds when native code changed. Production builds or updates are dispatched separately for a release that says `Mobile production build: run`. |
| BJCP helper (style-help.meadtools.com) | Its own Vercel project, `meadtools-style-helper`, with root `apps/bjcp-helper` (`apps/bjcp-helper/vercel.json`) | `main`. It skips builds when `scripts/app-impact.mjs bjcp-helper` finds no helper changes. Its chat settings live on the web app. See [BJCP helper](../developer/bjcp.md#configuration).                                                       |
| Weblate (translations.meadtools.com)   | Own server                                                                                                      | See the [Weblate operations guide](../../ops/weblate/README.md)                                                                                                                                                                                |

Vercel skips a web build when `scripts/app-impact.mjs web` says nothing web-related changed. That’s the `ignoreCommand` in `vercel.json`.

## Checking a deploy

After a deploy, confirm the deployed SHA is the one you expected, then check:

- **Web:** sign in, open a saved recipe and one of its brews, and load the API reference. Check that a public recipe or brew doesn’t show private fields.
- **Mobile:** note the exact build and which API it points at, then sign in, open a brew, and save and sync an entry offline.
- **BJCP helper:** both editions classify, and the catalog loads.
- **Chat and MCP:** a chat turn completes, and an MCP client lists and calls tools.

If a migration ran, write down whether the previous deploy can still run against the new schema. Rolling back code doesn’t undo data changes. If it can’t, fix forward. See [Monthly release gate](monthly-release-gate.md#when-something-goes-wrong).

## Scheduled jobs

Defined in `vercel.json` and authorized with `CRON_SECRET`. Times are UTC.

| Job                                                                                               | Runs         | Does                                                                                                                                      |
| ------------------------------------------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| [`premium-allowances`](../../apps/web/app/api/cron/premium-allowances/route.ts)                   | Every 15 min | Grants monthly chat credits due to annual Premium members. See [Annual Premium](../developer/premium.md#monthly-credits-on-annual-plans). |
| [`daily-recipe-activity`](../../apps/web/app/api/cron/daily-recipe-activity/route.ts)             | 02:00 daily  | Emails recipe owners about yesterday’s comments and ratings, clears old activity and deletes expired hosted chats                         |
| [`reconcile-chat-reservations`](../../apps/web/app/api/cron/reconcile-chat-reservations/route.ts) | Every 5 min  | Settles credit reservations left by interrupted chat turns and purges expired anonymous BJCP chat sessions                                |
| [`product-updates`](../../apps/web/app/api/cron/product-updates/route.ts)                         | Every 5 min  | Sends the [product-update email](monthly-release-emails.md), production only                                                              |
| [`cleanup-brew-images`](../../apps/web/app/api/cron/cleanup-brew-images/route.ts)                 | Every 15 min | Deletes stored files for removed brew, recipe and chat photos                                                                             |

If a job looks stuck:

- A **401** means the scheduler’s secret doesn’t match that environment’s `CRON_SECRET`.
- A **200** doesn’t mean every item worked. Read the counts in the response. Image cleanup reports a `failed` count, for example.
- Don’t trigger a job by hand until you know which items already went through. Product updates and credit grants in particular must not run twice for the same people.

Keep secrets, auth headers and user data out of reports and screenshots.

## Configuration reference

Environment variables for each feature are listed with the code that reads them:

- Hosted chat and credit purchases: [Hosted chat](../developer/hosted-chat.md)
- Premium, Stripe and Ko-fi: [Premium and billing](../developer/premium.md#configuration)
- BJCP helper chat: [BJCP helper](../developer/bjcp.md#configuration)
- Everything else, with comments: `.env.example`

Secrets live only in Vercel environment settings, never in Git, screenshots or chat.

## Other procedures

- Monthly releases: [Monthly release gate](monthly-release-gate.md) and [Scheduled release jobs](release-jobs.md)
- Deletion requests: [Delete a user’s data](data-deletion.md)
- Database access rules: [Database](../developer/database.md#who-can-read-the-database)
- MCP client packages and store listings: `integrations/`, packaged with `npm run mcp:package --workspace @meadtools/web`. The script reads `integrations/review-materials.md` and `integrations/recording-run-sheet.md`, so keep those names.
