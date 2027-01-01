# MCP recipe draft handoff

A successful MCP recipe result can include a link to an unsaved copy in the web builder. An account recipe is created only after an explicit save. Keep three identifiers separate when diagnosing a broken link.

| Identifier | Where it works | Lifetime |
| --- | --- | --- |
| Original `#mcp-…` link | Signed in to the account that generated the draft | 24 hours from creation |
| Local `?draft=…` address | Browser and origin that opened the draft | While the local handoff and editable recipe remain in browser storage |
| Saved recipe ID | Normal recipe routes and permissions | Independent of the draft |

## Create a handoff

The [MCP server](../../apps/web/lib/mcp/server.ts) adds a name, recipe data, assumptions and warnings to the versioned payload. The [draft store](../../apps/web/lib/mcp/draft-store.ts) encodes it and writes an owner, random UUID and expiry to `mcp_draft_handoffs`. The [builder URL](../../apps/web/lib/mcp/draft-link.ts) uses the configured app origin and the UUID in its fragment. Preserve the exact link returned by the tool. If creation fails, inspect `builderLinkError` on the recipe result.

## Open the original link

[DraftRecipeBuilder](../../apps/web/components/recipeBuilder/DraftRecipeBuilder.tsx) validates the ID and posts it as a JSON string to [POST /mcp/draft](../../apps/web/app/mcp/draft/route.ts). The route checks the web user and returns private, uncached responses.

- **401** prompts sign-in with a return path that includes the original fragment.
- **404** covers invalid IDs, another owner, missing rows and expired drafts. The expiry check applies even before cleanup. Creating a new handoff removes expired rows.
- **500** indicates the lookup or decoding failed. Check the server failure separately from permission issues.

## Resume edits

The web chat’s draft card also uses this step. It has the draft already, so it skips the MCP link and goes straight to a local address. See [Hosted chat](hosted-chat.md#recipe-draft-card).

[Local hydration](../../apps/web/lib/draft-handoff.ts) creates a new browser UUID, stores separate copies of the handoff and editable recipe, and replaces the fragment with the local address. Reopening the original link starts a fresh copy. Missing nutrient data receives shared defaults. A legacy encoded fragment can still be decoded locally. Treat those links as private because they carry recipe data.

## Verify the boundary

Run `npm run test:recipe-workflows` and, from `apps/web`, `node --import tsx --test lib/draft-handoff.test.ts`. Check sign-in, wrong account and expiry separately with local fixtures. Open a valid handoff, edit an ingredient and reload the local address. Verify the edit survives, the home draft is unchanged and opening the save confirmation alone creates no saved recipe.
