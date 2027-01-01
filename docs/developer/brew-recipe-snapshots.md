# Recipe snapshots

A brew stores its own copy of the recipe it was made from. Editing the recipe later never changes an existing brew unless the owner chooses to update it. Without this, editing a recipe could rewrite the plan of a batch that’s already fermenting.

The helpers are in `packages/brew-domain/src/recipe-snapshot.ts` and `recipe-snapshot-diff.ts`. The database work is in `apps/web/lib/db/brews.ts`.

## Creating a brew

A brew can be created from the user’s own recipe or from another user’s public recipe. Either way, the brew copies the recipe’s name and data and records the source recipe ID, the source owner’s user ID and their public username at that moment. The new brew is private and belongs to the user who created it.

“Save a Copy of this Recipe” is a separate action that creates a new recipe, not a brew.

When the builder saves a new recipe with **Create a brew from this recipe after saving**, it makes two requests. If the second one fails, the recipe is already saved, and the dialog retries brew creation with the saved recipe’s ID instead of saving another copy.

## Updating a snapshot

When an ongoing brew is opened, the source recipe is compared with the snapshot. If the content or name differs, **Update recipe snapshot** appears. A visibility change alone doesn’t count as a difference.

The confirmation lists changed sections. Updating:

- replaces the snapshot used for planned amounts, remaining additions and estimates
- keeps every logged entry, reading and measurement exactly as recorded
- keeps the previous snapshot in the brew data for recovery, though the page only shows the current one

Entries that refer to recipe items removed in the new version keep their links, but the new plan won’t match them.

## When updates aren’t allowed

- Completed brews keep their snapshot.
- For another user’s recipe, updating is allowed only while that recipe is public. If it becomes private, the brew keeps its snapshot and attribution but can no longer open or refresh from the source.

Making a recipe private also makes its linked public brews private. That’s handled by the recipe privacy update, not the snapshot code.

Run `npm run test:brew-domain` after changing snapshot comparison.
