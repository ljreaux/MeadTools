# Hosted chat

Hosted chat is the Chat screen on web and mobile. MeadTools calls the model, runs the tools and charges chat credits. [Chat and MCP](assistant.md) covers the tool layer it shares with MCP. This page covers what’s specific to hosted chat: access, limits, storage and billing.

## Who can use it

`apps/web/lib/db/chat-access.ts` decides. A user can chat when:

- chat is configured: `CHATBOT_ENABLED=true` and `OPENAI_API_KEY` set
- the account is active and has no payment restriction
- one of these is true: the user has Premium, an admin granted them access, or the admin rollout mode is `all_active_users` instead of the default `beta_allowlist`

Having access doesn’t give anyone credits. Paid Premium includes 1,000 credits a month. Manual Premium grants change access only (see [Premium and billing](premium.md)). Admins can also grant credits, and users can buy packs if purchases are on.

## Limits on a turn

Defaults are in `apps/web/lib/ai/chat-config.ts`. Each can be overridden with an env var (`CHATBOT_MAX_TOOL_CALLS`, `CHATBOT_MAX_PROVIDER_CALLS`, `CHATBOT_MAX_OUTPUT_TOKENS`, `CHATBOT_MAX_TOTAL_OUTPUT_TOKENS`, `CHATBOT_MAX_TOTAL_PROVIDER_TOKENS`, `CHATBOT_MAX_PROVIDER_INPUT_CHARACTERS`), but overrides are clamped to safe ranges.

| Limit                             | Default                                                                                |
| --------------------------------- | -------------------------------------------------------------------------------------- |
| Model                             | `gpt-5.6-luna` (`CHATBOT_OPENAI_MODEL`), medium reasoning (`CHATBOT_REASONING_EFFORT`) |
| Tool calls per turn               | 12                                                                                     |
| Model calls per turn              | 14                                                                                     |
| Output tokens per call / per turn | 4,000 / 8,000                                                                          |
| Total model tokens per turn       | 130,000                                                                                |
| Model input                       | 160,000 characters                                                                     |

A turn that reaches the total token limit makes one last call without tools, so the assistant answers from the lookups and calculations it already has and names anything it didn’t check. Those results aren’t saved between turns, so without that call the work would be lost. This means usage can go past the limit by one call.

`search_ingredients` (without `edition`) and `search_additives` return the whole catalog, whatever the search text. If the model calls one again in the same turn, it gets a short note pointing to the list it already has.

`evaluate_recipe` reports gravity, ABV and pH inputs back as the recipe’s claims or the brewer’s measurements. Chat removes any that don’t appear in the conversation or a record it read, and tells the model. If the ingredients don’t fill the stated batch, as with “water to 1 gallon”, and no water is listed, chat holds back the result, because its gravity would be far too high. It tells the model how much water to add before checking again, or to ask if the recipe never mentions water. Recipes that say they use no water, and ones made with juice that don’t mention water, aren’t held back. Both are in `apps/web/lib/ai/recipe-check.ts`.

MeadTools saves the conversation in its own database and sends `store: false` to the OpenAI Responses API. The provider adapter in `apps/web/lib/ai/openai.ts` surfaces failed completions without automatically retrying them.

Changing the model needs a matching pricing row in `credit_pricing_versions` and an evaluation run. Evaluations against a real model cost money, so get approval first.

### The finished turn

The server sends each finished turn as a `recipe.turn` event. Its shape is `chatTurnResultSchema` in `packages/chat-domain/src/turn-result.ts`, which the server, the website and the mobile app all use. Add a new part of a reply there first. Keep new parts optional, because older app versions stay installed.

When the assistant drafts a brew entry with `prepare_brew_action`, `brewActionFromTurn` finds it in the turn. A client shows it and saves it through the ordinary brew entry API once the user confirms. It sends the same `client_entry_id` on every try, so a retry can’t add the entry twice. The draft isn’t stored with the conversation.

### Photos

A user can attach one photo to a message, with or without text. It’s off until an admin turns it on in **Admin → Chat access**. That takes effect right away, with no env var or deploy. The web chat has a paperclip for it, and pasting an image works too. The mobile app has a button for the camera or photo library. `GET /api/chat/access` returns `photosEnabled`, so a client knows whether to offer it.

Each client shrinks the photo and sends it as `forwardedProps.photo` (`chatPhotoUploadSchema`). On the web, TanStack AI also copies `forwardedProps` into a legacy `data` field, so the web app removes that copy (`apps/web/lib/ai/chat-request-body.ts`). Otherwise the photo is sent twice and the request is too large. A photo turn then runs in this order:

1. **Check for free.** The photo is resized, its metadata is removed and the photo limits are checked. A refused photo returns a `code`, costs nothing and isn’t added to the conversation. A clearly unrelated request is also refused here, before the photo is read.
2. **Read it once.** `gpt-6.2-sol` turns the photo into structured notes (`apps/web/lib/ai/photo-reader.ts`). It needs its own pricing row. Without one, photo turns fail before spending anything.
3. **Answer from the notes.** The chat model gets the notes as text and never sees the photo, in that turn or later ones. Numbers too uncertain to use are left out of what it’s given.
4. **Save.** The notes are saved on the message in `chat_messages.photo_notes`. The photo is stored after the answer is saved, so a storage problem can’t lose the answer.

| The reader says                      | What happens                                                                                                     |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Known reading or other brewing photo | The chat model answers. The user has to confirm any number before it’s used                                      |
| Unclear                              | The chat model asks one short question                                                                           |
| Not brewing                          | The photo isn’t described or stored. A brewing question is still answered. Otherwise the user gets a fixed reply |
| Notes can’t be used                  | Same as above, with a reply asking for a better photo                                                            |

When the reader found numbers, the finished turn includes `photoChecks`. Both apps show them in a card where the user corrects or confirms them, or picks the scale if it wasn’t clear. That sends an ordinary message, so any value used is one the user sent. Picking the scale doesn’t confirm a number, so the assistant asks for that next. A confirmed juice label goes through `calculate_juice_sugar`, and its Brix replaces the catalog’s in a recipe. The card isn’t saved, but the notes are. After a reload, the user can answer the assistant’s question in the message box instead.

The reader’s call is charged in every one of these cases, because it was paid for.

The notes format and the rules for offering a reading are in `packages/chat-domain/src/photo.ts`. The reader’s instructions are in `packages/recipe-agent/src/photo-reader.ts`, and the chat model’s are in `hostedPhotoInstruction` in `policy.ts`. MCP doesn’t use any of this.

Photos are stored in the brew photo bucket under `chat-photos/`, by `apps/web/lib/db/chat-photos.ts`. They have their own limits (`CHAT_PHOTO_LIMITS`), separate from brew photos: 20 per conversation, 30 reads a day and 100 MB per account. The daily limit counts paid reads, so it includes photos that were turned away.

`GET /api/chat/photos/{photoId}` gives the owner a 60-second link while the conversation exists. Deleting a message, however it happens, clears `chat_photos.message_id`. The `cleanup-brew-images` cron then deletes the files of every photo without a message, and retries failures. New code that deletes conversations doesn’t need to handle photos.

## Conversations

Limits are in `packages/chat-domain/src/index.ts`:

- A conversation holds up to 500 messages or 1 MiB of text.
- The server loads up to 32 messages for model history.
- A conversation expires 90 days after its last turn. The daily cron deletes it.
- One turn at a time per conversation. A second tab is rejected before any credits are reserved.
- The client sends only the new message and an ID. The server loads the history itself, so a client can’t rewrite it, and a retried message ID isn’t processed twice.

Tables: `chat_conversations` (the thread), `chat_messages` (visible text and photo notes, never prompts, hidden reasoning or raw tool data), `chat_drafts` (recipe drafts), `chat_generations` (usage per answer), `chat_message_contexts` (which recipe or brew was attached) and `chat_photos` (private photos). Deleting a conversation deletes all of these, but not the billing records. Photo files follow within about 15 minutes.

### Recipe draft card

Web and mobile show the conversation’s latest draft in a card at the end of the chat. The model doesn’t write a draft link, unlike with [MCP](mcp-recipe-draft-handoff.md). Both cards use `inspectChatDraft` and `summarizeRecipe` from `packages/recipe-workflows`, so they agree on which drafts can open and which numbers to show.

- **Web** (`apps/web/components/chat/RecipeDraftCard.tsx`) copies the draft into browser storage with `openDraftHandoff` and opens `/recipe-draft?draft=…`. Each open makes a new copy.
- **Mobile** (`apps/mobile/src/chat/recipe-draft-card.tsx`) checks the draft revision with the server first, then resumes any local edits to that revision.

Two things the model can never do alone:

- **Save a recipe.** A draft stays a draft until the user names and saves it in the normal recipe flow.
- **Add a brew entry.** The model can propose one for a brew it read in the same turn. The user sees the exact entry and confirms it, and the normal ownership-checked route saves it.

## Credits

1,000 credits = US$1. Balances come from `credit_ledger_entries`, an append-only table: a database trigger blocks updates and deletes. Every purchase, grant, hold, charge and refund is its own entry with an idempotency key, and the balance is their sum. The math is in `@meadtools/credit-accounting`.

A turn works like a card hold:

1. **Hold.** Before calling the model, reserve 80 credits (`CHAT_TURN_PREAUTHORIZATION_CREDITS`). If the balance can’t cover it, the turn fails before anything is spent. The UI warns below 120.
2. **Run.** After each model call, the token usage is checkpointed.
3. **Settle.** Price the actual tokens with the pricing version and fee policy chosen at the start, charge that and release the rest of the hold. A photo read is priced at its own model’s rate, and both costs are added before the markup and rounding. Every model-backed turn costs at least one credit. Answers that don’t need the model, like refusing an off-topic question, cost nothing.

The hold is capped, so an expensive turn can leave a negative balance. The next turn is then blocked until the user tops up.

If a request dies partway, the five-minute `reconcile-chat-reservations` cron settles it from the checkpoints, or releases the hold if the model was never called. If it can’t tell whether a call happened, it keeps the hold for up to 24 hours, then settles what was checkpointed. MeadTools absorbs any cost it couldn’t measure.

## Buying credits

Credit packs (5,000 for $5, 10,000 for $10, 25,000 for $25) use Stripe Checkout. Purchases require hosted chat access, a configured chatbot, `CHAT_CREDIT_PURCHASES_ENABLED=true` and `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` are set. Production uses the catalog prices in `STRIPE_CREDIT_PRICE_STARTER`, `_STANDARD` and `_RESERVE`.

The browser sends only a pack ID. Credits are added only by the webhook (`apps/web/app/api/webhooks/stripe/`) after it verifies the signature and the paid session. The success redirect adds nothing. Refunds are reversed automatically when the math is clear. Disputes and anything unclear open a review case that blocks chat spending until an admin resolves it in **Admin → Chat access**.

## Usage records

`chatbot_usage_events` records each turn’s model, status, token counts, provider request IDs and timing. A photo read has its own `photo_*` columns, including the price version it was charged at, because the chat loop rewrites the main counts after every call. The settlement’s `metadata` records the photo’s share of the cost. The per-model table splits a photo turn between its two models. Tokens and cost are exact. The turn’s credits are charged once, so they’re split by cost. A photo turn counts as a request for both models, but only once in the totals. **Admin → Chat** reports usage and cost from these. Logs record IDs and token counts, never prompts, transcripts or keys.

Usage events and billing records aren’t deleted automatically yet. Only conversations expire.

## Tests

```sh
npm run test:chat-domain
npm run test:credit-accounting
npm run test:recipe-agent
npm test --workspace @meadtools/web
```

`test:chat-photos-postgres` runs whole photo turns through the real route, with fake models and storage. It needs a disposable database named `meadtools_chat_photos_test`.

These use no real model. A problem found during a real-model evaluation needs a deterministic regression test before it counts as fixed. The scenario prompts for real-model evaluations are in [docs/archive/qa/](../archive/qa/).
