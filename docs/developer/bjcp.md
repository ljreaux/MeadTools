# BJCP helper

The [style helper](https://style-help.meadtools.com) is a separate React and Vite app in `apps/bjcp-helper`. It has two forms: the 2026 form (`Helper2026.tsx`) and the 2015 wizard (`LegacyHelper.tsx`, loaded on demand). It talks to the MeadTools API for the ingredient catalog and the anonymous chat, and does everything else in the browser.

## Two classifiers, one set of rules

The 2026 rules that pick a style are in `packages/bjcp-domain/src/style-rules.ts`. Two classifiers call them:

| Classifier | Used by | Location |
| --- | --- | --- |
| `classifyMead` | The helper’s 2026 form, in the browser | `apps/bjcp-helper/src/lib/mead2026/classify.ts` |
| `classifyBjcpMead` | `POST /api/bjcp/classify`, hosted chat and the MCP `classify_bjcp_mead` tool | `packages/bjcp-domain/src/classify.ts` |

Each one turns its own input into the facts the rules need, then writes its own questions and entry text. The form accepts longer lists and names than the API does, so it doesn’t call `classifyBjcpMead` directly.

Make a rule change in `style-rules.ts`, raise `bjcpRulesVersion` and add a case to the package’s tests. `apps/bjcp-helper/tests/shared-domain.test.ts` checks that both classifiers suggest the same style.

The 2015 wizard has its own rules for the older edition. Don’t route its answers through the 2026 classifier.

## Data flow in the 2026 form

1. `useIngredients2026` loads the catalog from `GET /api/bjcp-ingredients`. If that fails, the form falls back to a bundled list and offers a retry.
2. The user’s choices form a `Mead2026` object (ingredients, sweetness, carbonation, strength, character, aging).
3. `classifyMead` returns the style and the required and optional entry text.
4. `CompetitionEntry` shows the text. If the user has edited it and then changes an input, they’re offered the new text rather than having their edits overwritten.
5. `persist.ts` saves the mead to local storage and encodes it in the share link as `#mead=…`. Existing share links have to keep working, so treat that encoding as a public format.

The API base URL comes from `VITE_MEADTOOLS_API_URL` and defaults to `https://meadtools.com`. Point it at `http://localhost:3000` to test against your local server.

## Commands

```sh
npm run dev --workspace @meadtools/bjcp-helper
npm test --workspace @meadtools/bjcp-helper
npm run typecheck --workspace @meadtools/bjcp-helper
npm run lint --workspace @meadtools/bjcp-helper
npm run build --workspace @meadtools/bjcp-helper
npm run test:bjcp-domain
```

Helper tests use mocked API responses. Cover a catalog failure, a custom ingredient and a share link from before your change.

## Server API

The helper uses these MeadTools routes, all in `apps/web/app/api/bjcp/` and published in the API reference:

| Route | Does |
| --- | --- |
| `GET /api/bjcp/catalog?edition=2026` | Ingredient catalog, with a versioned ETag |
| `GET /api/bjcp/styles?edition=2026` | Style codes, official links and declaration fields |
| `POST /api/bjcp/classify` | Runs `classifyBjcpMead`. No account or model. 32 KiB body, 60 requests per IP per minute. |
| `POST /api/bjcp/chat/sessions` | Starts an anonymous chat session: a bearer token good for 30 minutes and three messages |
| `POST /api/bjcp/chat/turns` | Sends a message with `{ requestId, message }`. Retrying the same `requestId` replays the answer without another model call. |
| `DELETE /api/bjcp/chat/sessions/current` | Deletes the session and its transcript |

The deterministic routes allow any origin. Chat routes only accept the exact origins in `BJCP_CHAT_ALLOWED_ORIGINS`, and the token lives in browser memory, not a cookie. A classification that needs more facts still returns 200, with `needs_clarification` and questions. Errors use `{ error: { code, message, retryAfterSeconds? } }`. The helper should keep the user’s form on any error.

## Anonymous chat

Helper chat is free and separate from hosted chat. It has its own OpenAI key, model (`gpt-6-luna` by default, in `apps/web/lib/ai/bjcp-chat-config.ts`) and spending cap, and never touches account credits. The model only extracts facts from the description and explains the result. The category always comes from `classifyBjcpMead`.

Limits, enforced in the database so they hold across server instances:

| Limit | Value |
| --- | --- |
| Session | 30 minutes, three messages |
| New sessions | 5 per IP per hour, 20 per IP per day, 100 per hour overall |
| Messages | 5 per session per minute, 30 per IP per hour, 100 per IP per day |
| Running at once | 1 per session, 2 per IP, 5 overall |
| Message size | 2,000 characters |
| Spending | US$5 per day and US$50 per month |

IPs are stored only as an HMAC using `BJCP_CHAT_ABUSE_SECRET` and scrubbed after 48 hours. Transcripts are deleted when the session expires, and the five-minute chat maintenance cron cleans up.

## Configuration

Set on the MeadTools backend, not the helper:

| Variable | Purpose |
| --- | --- |
| `BJCP_CHAT_ENABLED` | `true` turns helper chat on. Off by default. |
| `BJCP_OPENAI_API_KEY` | A key just for the helper. It never falls back to the hosted chat key. |
| `BJCP_CHAT_ALLOWED_ORIGINS` | Comma-separated exact origins, such as `https://style-help.meadtools.com` or `http://localhost:5173` locally. No wildcards or trailing slashes. |
| `BJCP_CHAT_ABUSE_SECRET` | At least 32 random characters. **Required even with chat off**, because the classify rate limit uses it. Keep it stable. To rotate it, turn chat off and wait 48 hours first. |
| `BJCP_OPENAI_MODEL` | Optional model override. Needs a matching row in `credit_pricing_versions`. |

To turn helper chat off immediately without a deploy:

```sql
UPDATE bjcp_chat_control SET enabled = false WHERE id = true;
```

The helper itself only needs `VITE_MEADTOOLS_API_URL`. Never put a key or secret in a `VITE_` variable, because they end up in the bundle.
