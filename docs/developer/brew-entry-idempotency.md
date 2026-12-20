# Brew entry retries

The mobile app queues brew entries while offline and sends them later. If the connection drops after the server saves an entry but before the app gets the response, the app retries, and the server must not save it twice. `client_entry_id` handles that.

## How it works

`POST /api/brews/{brew_id}/entries` accepts an optional `client_entry_id` UUID.

1. The app generates the UUID once, when it queues the entry.
2. Every attempt to send that entry uses the same UUID.
3. The server uses it as the row’s primary key, `brew_entries.id`, inserting with PostgreSQL conflict handling so concurrent attempts create one row at most.
4. A repeat for the same brew and owner returns the brew as if it had succeeded.
5. A UUID already used for a different brew or owner returns `409 Entry ID is already in use`.

Without `client_entry_id`, the database generates the ID as usual.

Stage changes work the same way. A queued stage change also sends `expected_stage`. If the brew has moved to a different stage since the change was queued, the server returns `409` with `code: "STAGE_CONFLICT"` and the current stage, and changes nothing.

## Code

- Server: `apps/web/lib/brews/createBrewEntryIdempotently.ts` and `apps/web/lib/brews/queuedStageChange.ts`
- Mobile queue: `apps/mobile/src/outbox/`
- Client method: `createBrewEntry` in [the API client](api-client.md)

## Limits

This only covers creating entries. Editing or deleting an entry needs a connection, because there’s no conflict handling for two devices changing the same entry. Adding offline edits would need entry revisions.

Tests: `npm test --workspace @meadtools/web` (see `createBrewEntryIdempotently.test.ts`) and `npm test --workspace @meadtools/mobile`.
