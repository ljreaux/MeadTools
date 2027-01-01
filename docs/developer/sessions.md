# Authentication

MeadTools has three kinds of signed-in caller. All of them end up as a numeric user ID inside a route handler.

| Caller                     | Credential                                              | Checked by                                                   |
| -------------------------- | ------------------------------------------------------- | ------------------------------------------------------------ |
| Web browser                | NextAuth session cookie (email and password, or Google) | `verifyUser` falls back to `getServerSession`                |
| Mobile app and API clients | MeadTools access token as `Authorization: Bearer …`     | `verifyUser` verifies the JWT                                |
| MCP clients                | OAuth access token issued by the MCP flow               | `authenticateMcpAccessToken` in `apps/web/lib/mcp/access.ts` |

## In a route handler

```ts
const userOrResponse = await verifyUser(req);
if (userOrResponse instanceof NextResponse) return userOrResponse;
const userId = userOrResponse;
```

[verifyUser](../../apps/web/lib/userAccessFunctions.ts) tries the bearer token first, then the browser session. It returns a 401 response if neither identifies a user.

`verifyUser` only says _who_ is calling. The handler or the `lib/` function it calls still has to check that the record belongs to `userId`, and whether the feature needs Premium or admin access. Use `verifyAdmin` for admin routes and `getPremiumAccessStatus` in `apps/web/lib/db/premium-access.ts` for paid features.

One thing to watch: if a bearer token is invalid, `verifyUser` quietly falls back to the browser session. A request that works in your signed-in browser can still fail from mobile, so test API changes with a bearer token too.

## Access and refresh tokens

- `POST /api/auth/login` takes an email and password and returns an access token (valid one week) and a refresh token (90 days). The other sign-in routes return the same pair (`issueSessionTokens` in `apps/web/lib/auth/refresh-token.ts`).
- `POST /api/auth/verify-token` exchanges a Google token for MeadTools tokens. Mobile uses this for Google sign-in. If no account uses that Google address, it answers 404, unless the request includes `createAccount: true`. The app sends that only after the person agrees to create an account.
- `POST /api/auth/apple` does the same for Sign in with Apple on iOS. It takes Apple’s identity token, the raw nonce and the one-time authorization code. It signs in the account linked to that Apple ID, or links an account with the same verified email. Otherwise it answers 404, unless `createAccount: true` is sent. It also exchanges the code for an Apple refresh token, stored encrypted in `apple_accounts`, so account deletion can revoke it. Configuration: `APPLE_CLIENT_IDS`, `APPLE_TEAM_ID`, `APPLE_SIGN_IN_KEY_ID`, `APPLE_SIGN_IN_PRIVATE_KEY` and `THIRD_PARTY_TOKEN_ENCRYPTION_KEY` (see `.env.example`).
- `POST /api/auth/refresh` returns a new access token and a new refresh token, so only an account unused for 90 days has to sign in again. An app that ignores the new refresh token keeps working until its first one expires. It checks that the refresh token belongs to the user with the email in the request.

Tokens are signed with `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET`.

A deactivated or deleted account (`isUsableAccount` in `apps/web/lib/auth/account-state.ts`) gets 401 from every route that checks a token or session, even if its token hasn’t expired. Self-service deletion is covered in [Delete a user’s data](../maintainer/data-deletion.md).

## Mobile sessions

Mobile keeps the session in Expo SecureStore (`apps/mobile/src/auth/session-storage.ts`). The [session manager](../../apps/mobile/src/auth/session-manager.ts), set up by the provider in `apps/mobile/src/providers/app-providers.tsx`, hands the current access token to the [API client](api-client.md) and refreshes it when it expires. Signed-out requests carry no token, so public routes work without an account. Requests that arrive during a refresh wait for the same refresh call instead of starting their own.

The app opens signed in from the saved session without waiting for the server. If an expired token can’t be refreshed because there is no connection or the server is failing, the account stays signed in and the next request tries again. Only a refused refresh at launch signs it out and opens sign-in: a 400, 401 or 403, or the refresh route’s 500 with `Invalid refresh token`. Later in a session, a refused refresh leaves the screen open with its **Sign in again** action (`sessionExpired` from `useSession`), so unsent work isn’t interrupted.

Leaving an account closes every screen and clears the query cache. Signing in keeps the open screens and hands over the recipe built while signed out (`apps/mobile/src/recipes/draft-handover.ts`).

If the user signs out or switches accounts while a refresh is in progress, the provider checks the session again before saving the new token. Queued offline entries belong to the account that created them and are never sent under a different account. Brew reminders on the phone belong to an account the same way: signing out or signing in to another account cancels them, while an expired session keeps them (see [Mobile brew reminders](mobile-reminders.md)).

## Password reset

`POST /api/auth/request-reset` always returns the same response whether or not the email exists, so it can’t be used to find accounts. The emailed link is a JWT valid for 15 minutes (`apps/web/lib/auth/passwordReset.ts`). Locally, reset emails need the email settings in `.env.local`.

## MCP

External AI clients connect through OAuth with separate consent for reading the user’s own recipes and brews. See [Chat and MCP](assistant.md).

## Tests

`npm run test:api-client`, `npm test --workspace @meadtools/web` and `npm test --workspace @meadtools/mobile`. When you change auth, cover an expired access token, a rejected refresh, switching accounts during a refresh and a request for another user’s record.
