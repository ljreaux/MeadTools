# Inventory and equipment

Inventory tracks what a user owns: consumables like honey, yeast and empty bottles, finished bottles of mead, and equipment like fermenters. Brews and inventory are separate records. Logging an addition in a brew can deduct stock, but it doesn’t have to. Logging without a deduction is normal, and it’s what happens for users without Premium.

The rules are in `packages/inventory-domain/src/`. Database work is in `apps/web/lib/db/inventory*.ts`, `brew-inventory.ts` and `equipment.ts`. The user-facing behavior is described in [Track stock, bottles and equipment](../guides/inventory.md).

## Access

`resolveInventoryAccess` in `access.ts` takes the account status and returns:

- `canRead`: any active user. Inventory stays readable after Premium ends, so people can still see and export their stock.
- `canManage`: active user with Premium.
- `usageMode`: `inventory_available` with Premium, otherwise `without_deduction`, so brew logging skips stock.

Routes still check that every item belongs to the caller.

## Modules

| File                                                        | What it does                                                                                                                                           |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `quantity.ts`                                               | Unit conversion. Mass converts to mass and volume to volume, never between the two, since honey density varies.                                        |
| `stock-matching.ts`                                         | Matches a recipe or brew line to a stock item. Category, compatible units and reconciliation status filter candidates before name matching ranks them. |
| `consumption.ts`, `brew-usage.ts`                           | Deductions from brew entries, including corrections when an entry’s amount changes                                                                     |
| `bottling.ts`, `finished-mead.ts`                           | Packaging deductions and finished bottle counts by size                                                                                                |
| `costing.ts`, `recipe-costing.ts`                           | Weighted average cost and recipe and brew cost estimates. See [Find the cost of a batch](../guides/costs.md).                                          |
| `equipment.ts`, `equipment-groups.ts`, `brew-containers.ts` | Vessels, counts and which brews they’re assigned to                                                                                                    |
| `collection-transfer.ts`, `stock-transfer.ts`               | Spreadsheet import and export. See [Inventory collection workbooks](inventory-transfers.md).                                                           |

## Matching packaging

To match bottles automatically, the stock name needs one recognizable size. “750 mL green bottles” works. “Green bottles” has no capacity, so the user has to pick the stock item by hand.

## How writes are protected

Inventory writes go through `createInventoryOperation` in `apps/web/lib/db/inventory.ts`. The caller supplies an operation key (a UUID generated once per user action) and the request.

- **One transaction.** The operation locks the account row, checks Premium again, runs the change and stores its result in `inventory_operations`. If any step fails, nothing is saved. Bottling uses this to save packaging, deductions and finished bottles together. A bottling saved without a stock choice, including from free accounts, also records the packaged volume on the brew and its timeline in the same transaction.
- **Safe retries.** If the same key arrives again with the same request, the stored result is returned and nothing runs twice. The same key with a different request fails with `OPERATION_CONFLICT`.
- **Lock order.** Writes lock account, then brew, then entry, then stock, in that order, to avoid deadlocks. Keep that order in new code.

When an entry’s amount changes, compare it with the deduction already linked to that entry so the stock is corrected, not deducted again.

Run `npm run test:inventory-domain`, and `npm test --workspace @meadtools/web` for changes in `apps/web/lib/db/`. Locking and rollback can only be checked against a real database, so test those on a disposable local one, never your main development data.
