# Chat and MCP

MeadTools exposes its brewing tools to AI in two ways. Both use the same tool definitions from `@meadtools/recipe-agent`, so a calculator fix lands in both.

- **Hosted chat** is the Chat screen on web and mobile. MeadTools calls the model, runs the tools and charges chat credits.
- **The MCP server** lets an outside client like Claude or ChatGPT call the tools directly. The client’s own model does the talking, so no credits are used. It requires Premium.

## Where the code is

| Piece | Location |
| --- | --- |
| Tool definitions, input schemas and the hosted policy | `packages/recipe-agent/src/`, which exports `recipeAgentTools` and `mcpAgentToolDefinitions` |
| Recipe tasks the tools call | `packages/recipe-workflows/src/`, such as `build-recipe-draft.ts` |
| Calculations | `packages/core/src/` |
| Hosted chat route | `apps/web/app/api/chat/recipe/route.ts` |
| Hosted chat turn loop, model client and streaming | `apps/web/lib/ai/`: `chat-service.ts`, `openai.ts`, `tanstack-chat-stream.ts` |
| Conversations | `apps/web/app/api/chat/conversations/` |
| MCP endpoint | `apps/web/app/mcp/route.ts` |
| MCP server, OAuth and consent | `apps/web/lib/mcp/`: `server.ts`, `oauth.ts`, `access.ts`, `usage.ts` |
| Message and stream types | `packages/chat-domain/src/` |

## A hosted chat turn

1. `POST /api/chat/recipe` authenticates the user and checks chat access (`requireChatbotUser`).
2. It reserves credits for the turn from the active pricing. If the balance is too low, the turn fails with `InsufficientCreditsError` before the model is called.
3. `streamRecipeChatTurn` sends the conversation and tool list to the model and runs each tool call. Turns are capped on tool calls, provider calls, input size and tokens (for example 12 tool calls per turn), set in `apps/web/lib/ai/chat-config.ts`.
4. Tool progress and the answer stream back to the client as `chat-domain` events. The final usage settles the credit reservation and the turn is saved to the conversation.

[Hosted chat](hosted-chat.md) covers access, limits, conversation storage and credits.

## An MCP call

1. The client signs in through OAuth. Consent requires active Premium, and reading the user’s own brews and recipes is a separate permission the user can grant or decline.
2. Each request to `/mcp` is authenticated with `authenticateMcpAccessToken`, which returns the user and the granted scope.
3. `createMeadToolsMcpServer(userId, scope)` lists the tools. Account tools are left out unless the scope includes account reads, and calling one without that scope is refused.
4. Calls go through `executeLimitedMcpTool`, which caps concurrent calls and calls per minute.
5. A recipe tool can return a link that opens the draft in the web builder. See [Recipe draft links](mcp-recipe-draft-handoff.md).

## Data the tools can see

- **Calculators** take everything they need as input and never read the database.
- **Public reads** return public recipes, and brews that are public and linked to a public recipe. Visibility is checked again on every read by ID, not just in search.
- **Account reads** go through `createAccountReadAdapter`, which only queries the authenticated user’s records. A record ID from another account returns nothing.

## MCP permissions and limits

The MCP server only runs when `PREMIUM_MCP_ENABLED=true` and the user has Premium. OAuth grants one or two scopes, defined in `packages/recipe-agent/src/mcp-permissions.ts`:

| Scope | Tools the client sees |
| --- | --- |
| `mcp:tools` | 28 tools: calculators, public recipe and brew search, BJCP, catalog search, wiki, gravity targets and recipe drafts |
| `mcp:tools mcp:account:read` | All 35: the above plus seven account reads (`list_recipes`, `get_recipe`, `list_brews`, `get_brew`, `get_brew_timeline`, `get_brew_sensor_history`, `summarize_brew_sensor_history`) |

Hosted chat always gets the account reads, bound to the signed-in user. Each MCP account allows 2 calls at once and 60 a minute (`apps/web/lib/mcp/usage.ts`). Usage is recorded per tool in `mcp_tool_usage`, as metadata only.

Hosted chat and MCP share every other tool, with these differences:

| Tool | Where | Why |
| --- | --- | --- |
| `prepare_brew_action` | Hosted chat | Drafts a brew entry for the chat screen’s review card. Nothing is saved until the user confirms it there. MCP can’t draft or save brew entries. |
| `record_recipe_plan`, `explain_recipe` | Hosted chat | They work on the recipe in the current chat. |
| `calculate_ingredient_volumes` | MCP | `evaluate_recipe` returns the same volumes, so hosted chat uses only that. |
| `evaluate_recipe` | Both | Hosted chat leaves out the `recipeData` and `nutrients` inputs. They’re large, and hosted chat sends every definition with each model call, so each one counts toward the turn’s token limit. |

When testing a client, check tool names as well as the count, and refresh the client’s connection after changing tools, since clients cache the list. The client packages and store listings are in `integrations/` (`npm run mcp:package --workspace @meadtools/web`).

## Changing a tool

1. Change the definition or its workflow in `recipe-agent` or `recipe-workflows`, and the math in `core` if needed.
2. Add tests for a valid call, a missing input, a denied account read and a retry. Run `npm run test:recipe-agent`, `npm run test:recipe-workflows` and `npm test --workspace @meadtools/web`.
3. Reconnect an MCP client and check that the tool list and a sample call still work. Clients cache tool lists, so refresh the connection first.

Evaluations that call a real model cost money. Use the deterministic fixtures in `apps/web/lib/ai/fixtures/` for tests and get approval before running paid evaluations.
