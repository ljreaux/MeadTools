# Integrate with MeadTools

There are three ways for outside software to use MeadTools, depending on what it is.

| You’re building | Use |
| --- | --- |
| An app or script that reads and writes a user’s data | The HTTP API with a MeadTools access token |
| An AI assistant integration | The [MCP server](assistant.md) |
| A hydrometer or logger that posts readings | The hydrometer ingest routes. See [Hydrometer readings](devices.md). |

## The HTTP API

The [API reference](https://meadtools.com/api) lists every public operation. It’s generated from `apps/web/public/openapi.json`, which is also browsable under **API reference** in these docs. Paths in the reference are relative to `/api`.

To call an authenticated operation:

1. `POST /api/auth/login` with the user’s email and password. The response has an `accessToken` and a `refreshToken`.
2. Send `Authorization: Bearer <accessToken>` with each request.
3. When a request returns 401, call `POST /api/auth/refresh` and retry with the new token. Keep the new `refreshToken` from that response too; it replaces the old one, which lasts 90 days.

Access tokens last a week. See [Authentication](sessions.md) for details.

From TypeScript, [`@meadtools/api-client`](api-client.md) does this for you and validates responses with the same schemas the server uses.

Some routes the website uses aren’t in the reference, such as chat, billing, admin and webhooks. They can change without notice, so don’t build on them.

## Recipe drafts from tools

A recipe workflow can return a link that opens an unsaved draft in the web builder. Nothing is saved to the account until the user chooses to save. MCP drafts are stored server-side for 24 hours and only open for the account that created them. See [Recipe draft links](mcp-recipe-draft-handoff.md).

## Wiki content

Tools search a bundled index of wiki articles and fetch the live page when they need its content. To update the index after wiki pages move or are added, see [Wiki search catalog](../../packages/wiki-knowledge/README.md).
