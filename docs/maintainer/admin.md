# Admin console

`/admin` is available to admin accounts. Every admin API route checks `verifyAdmin` on the server, so hiding the menu isn’t what protects it. Before changing anything, confirm you’re on the right environment (production vs. preview vs. local).

| Section | Use it to |
| --- | --- |
| **Users** | Look up an account, edit details, see and change Premium. See [Premium and billing](../developer/premium.md#admin-changes). |
| **Premium** | See Premium totals: active, blocked, expiring, needing attention |
| **Chat** and **Chat access** | See chat usage and change who can use hosted chat. See [Hosted chat](../developer/hosted-chat.md#credits) for how credits are counted. |
| **Recipes** and **Brews** | Find a record by ID or owner |
| **Ingredients**, **Yeasts**, **Additives** | Fix catalog entries. After editing, run a known recipe through the builder and check the result and search. |
| **Maintenance** | Rebuild stored estimated ABV |

Being an admin doesn’t mean a change is approved. For account and billing changes, see [Account and billing support](support.md).

## Rebuild a brew’s estimated ABV

A brew stores an estimated ABV calculated from its readings, volumes and secondary additions. If those were fixed after the fact, the estimate can be out of date.

1. Open the brew and check its OG, FG, volume entries and secondary additions. If any are wrong, fix them through the normal brew screens first.
2. Go to **Maintenance → Rebuild estimated ABV**, choose **One brew** and enter the brew ID.
3. Choose **Preview**. It shows how many brews would be rebuilt, not the new ABV. For one brew, expect a count of 1. If it isn’t, stop.
4. Choose **Rebuild estimates** and confirm.
5. Reopen the brew and check the estimate against the readings. Note what you did in the support case.

**All brews** rebuilds every brew that has an owner. It processes ten at a time and moves forward with a cursor. Each brew is its own transaction, so if the run stops partway, the brews already done stay rebuilt. Note where it stopped and why before running it again. For a single support case, always use **One brew**.

The code is in `apps/web/components/admin/EstimatedAbvRebuild.tsx` and `apps/web/app/api/admin/maintenance/rebuild-estimated-abv/route.ts`.
