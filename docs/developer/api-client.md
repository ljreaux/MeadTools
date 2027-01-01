# API client

`@meadtools/api-client` is a typed wrapper around the MeadTools HTTP API. Mobile uses it for every request. It validates what it sends and receives against the [contract schemas](api-contract.md), so a mismatch shows up as a clear error instead of a broken screen.

The package has no React, storage or sign-in logic. You give it a base URL, a `fetch` function and a way to get the current access token.

## Create a client

```ts
import { createMeadToolsApiClient } from "@meadtools/api-client";

const api = createMeadToolsApiClient({
  baseUrl: "http://localhost:3000",
  fetch: (url, init) => fetch(url, init),
  getAccessToken: () => session?.accessToken
});

const brew = await api.getBrew(brewId);
```

Mobile does this in `apps/mobile/src/api/client.ts`, using Expo’s `fetch` and the session from its auth provider. `getAccessToken` is called on every request, so a refreshed token is used right away. Refreshing and storing tokens is the app’s job. See [Authentication](sessions.md).

## Errors

| Error                    | When                                                                                                                                                                                         |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MeadToolsApiError`      | The server returned a non-2xx status. `status` and `body` hold the response, and the message is the server’s `error` field when there is one.                                                |
| `MeadToolsContractError` | The request you passed, or the response that came back, doesn’t match the schema. `value` holds the data. A contract error on a response usually means the server and contract have drifted. |
| Transport errors         | Whatever your `fetch` throws. Mobile wraps these in its own `ConnectionError` so it can tell “offline” apart from “server said no”. Its requests also time out after 30 seconds, plus time for large uploads (`apps/mobile/src/api/request-timeout.ts`); chat answers stream without a limit.                                                          |

## Add a method

Methods live in `createMeadToolsApiClient` in `packages/api-client/src/index.ts`. A typical one:

1. Validates the input with the request schema and throws `MeadToolsContractError` if it doesn’t match.
2. Calls the shared `request` helper with the path and method.
3. Parses the response with the response schema.

Copy an existing method such as `getBrew` or `createBrewEntry`, then run `npm run test:api-client`.

## Retries from offline clients

`createBrewEntry` accepts an optional `client_entry_id`. Generate one UUID when the entry is first queued and send the same one on every retry. The server uses it as the entry’s ID, so a retry that reaches the server twice still creates one entry. `createBrew` and `createRecipeComment` take an ID the same way, and `createRecipe` takes `retry`. See [Brew entry retries](brew-entry-idempotency.md).

Chat responses are a stream rather than JSON. The client reads them with the event format from `@meadtools/chat-domain/stream`. `streamChatMessage` can carry one photo, and `getChatPhotoAccess` returns a 60-second link to a saved one.
