# Mobile AI chat verification

## Access and read-only credit history (#643) — December 7, 2026

Tested against the normal local development backend and database using the
existing signed-in account. No model turns, purchases, ledger mutations or new
test records were created.

### iOS

iPhone 17 Pro simulator, iOS 26.2, rebuilt Expo development client.

- Account remains the landing screen; its AI chat link opens the screen with an
  Account back button and the existing tabs.
- Server-reported access, available balance and existing credit history render.
  Usage, Premium allocations and other grants show labels, signed whole-credit
  amounts and localized timestamps. The balance matched Account.
- Refresh succeeds. With the local backend deliberately stopped, refresh shows
  both access and wallet errors and retains previously loaded history.
- Restoring the backend and refreshing clears both errors and reloads the live
  wallet. Back returns to Account.
- No prices, purchase controls, checkout links or model-turn controls appear.

### Android

Medium_Phone_API_36.1 emulator, API 36.1, rebuilt native debug client.

- Account opens normally; AI chat opens from its link and keeps the existing tabs.
- Loading indicators precede the access response and wallet history. The live
  balance and activity match iOS and Account.
- With the local backend deliberately stopped, refresh shows both access and
  wallet errors and retains previously loaded history.
- Restoring the backend and refreshing clears both errors and reloads the live
  wallet. Back returns to Account.
- No prices, purchase controls, checkout links or model-turn controls appear.

### Automated checks

- Mobile: 220 tests; API client: 53 tests; localization: 3 tests.
- Mobile lint, Mobile and API-client typechecks, and platform exports pass.
- Client regression checks cover bearer authentication, cursor encoding, query
  validation, malformed responses, 401 errors, payment restriction and negative
  balances. Mobile tests distinguish Premium grants from other activity labels.
- Anonymous local `/api/chat/access` returns 401.

### Limits and follow-up

The existing account has fewer than 20 activity entries, so live pagination,
empty history, negative balance and denied/restricted access UI were not
exercised on these devices. Cursor transport and restricted/negative response
handling have deterministic client coverage. No credit or entitlement records
were changed merely to manufacture these states.

The iOS 27.0 simulator exits before JavaScript loads, including after a native
rebuild. Its crash trace starts in
`UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`; iOS 26.2 works.
This native compatibility issue remains outside #643. The Android emulator
initially stalled in System UI, then recovered; the app subsequently loaded.

Conversations, message sending and drafts remain for #644–#646. Live-provider
checks require explicit approval of model, expected turns and spend.

## Conversation management (#644) — December 7, 2026

Tested on the iPhone 17 Pro simulator (iOS 26.2) and
Medium_Phone_API_36.1 Android emulator using the existing development clients,
normal local backend/database and signed-in account. No model turns or credit
mutations were performed. This slice was committed separately after review.

### iOS

- AI chat opens Conversations. Active and archived lists load; changing filters
  removes chats that no longer match.
- Created **Mobile parity 644 iOS**. A whitespace-only rename is rejected;
  saving a valid title updates the heading and list.
- Archive moves the chat out of Active into Archived; Restore returns it to
  Active. Empty archived results show the empty-state text.
- Server search finds the named chat and an existing conversation. The existing
  transcript renders user and assistant messages without sending a new turn.
- Delete opens the permanent-deletion confirmation. Cancel preserves the chat.
- Stopping the backend and refreshing a loaded thread shows a recoverable
  error, retains the transcript and disables conversation changes. Restoring
  the backend and refreshing clears the error and enables changes again.

### Android

- Account → AI chat → Conversations works with the existing tabs and back
  navigation. Lists show the same records as iOS.
- Created **Mobile parity 644 Android** and renamed it through the inline title
  field. The save action remains reachable with the keyboard open, and saving
  dismisses the keyboard.
- Archive and Restore update the displayed state. Server search narrows the list
  to the named chat. An existing transcript renders user and assistant messages.
- Delete opens the permanent-deletion confirmation. Cancel preserves the chat.
- Stopping the backend and refreshing shows the connection error, keeps loaded
  messages visible and disables changes. After backend recovery, Refresh
  restores normal controls and clears the error.

### Automated checks and boundaries

- Mobile: 223 passing tests; API client: 56; localization: 3.
- Mobile lint, Mobile/API-client typechecks and iOS/Android exports pass.
- Deterministic tests cover route methods/authentication, normalized names,
  encoded search/cursors, invalid IDs/queries, response validation and server
  errors. Writes are not automatically retried. Transcript pages merge in
  chronological order with the newest copy winning overlap; citation links
  permit only HTTP(S). 401/403/404 responses hide retained private data.
- No server route, schema or database migration changes.
- Actual permanent deletion was not performed; the client DELETE contract is
  covered with a fake transport. Both useful test conversations remain Active
  for review. Live multi-page lists/transcripts and a second-account switch
  were not exercised; pagination transport and transcript merging are covered
  deterministically. No existing conversation content was edited.
- Messages are selectable plain text in this slice. Live responses, streaming
  presentation and recipe drafts remain for #645–#646.

## Messages and streaming (#645) — December 7, 2026

Tested on iPhone 17 Pro / iOS 26.2 and Medium_Phone_API_36.1 / Android API
36.1 using the existing native development clients. This slice and #644 were committed separately after review. No real model provider calls or credit-ledger changes were made.

### iOS

- Blank input disables Send. Sending shows the newest user text and tool-phase
  progress, with conversation management disabled during the request.
- The native stream displays partial text and UTF-8 emoji. On completion the
  preview is replaced with the reconciled transcript and a citation button.
- Simulated HTTP 402 shows the credit error and preserves the rejected text.
- Stop clears the transient preview, shows the pending server message and
  prevents a fresh send while delivery is unresolved. Check delivery later
  recovers the completed answer without replaying the request.
- A simulated stream error shows the saved failed user turn and an explicit
  retry action. Retrying succeeds with a new client message ID.
- The exact prompt **What can you do?** was sent through the real local chat
  endpoint. Its provider-free capabilities response streamed and persisted in
  **Mobile parity 644 iOS**. Reload reconciled the saved user/assistant pair.

### Android

- Typed a message, scrolled Send above the open keyboard and sent it. The
  keyboard dismissed; partial text and a revised preview with emoji appeared.
- A simulated stream error retains the failed user turn; explicit retry returns
  the completed answer and citation button.
- Stop and later Check delivery recover a completed answer without resubmitting
  it. The composer stays blocked while the server turn is pending.
- Simulated HTTP 402 displays the credit error and restores the rejected text.
- The exact **What can you do?** prompt also passed through the real local chat
  endpoint and persisted its provider-free reply in **Mobile parity 644 Android**.

### Test fixture and automated checks

`apps/mobile/scripts/chat-stream-fixture.mjs` is a loopback-only verification
proxy. The normal local web backend runs on port 3002; the proxy runs on 3000.
Ordinary reads and conversation ownership checks go to that backend and its
normal database. Simulated message history lives only in proxy memory and is
removed when the proxy stops. It does not replace or reset the local database.

Run with `node apps/mobile/scripts/chat-stream-fixture.mjs
http://127.0.0.1:3002 /tmp/chat-fixture-mode`; put `success`, `failure`, `slow`,
`truncated`, `credits`, `denied`, or `rate` in the control file. All chat-turn
POSTs are simulated except in `capabilities` mode, where only the exact
provider-free prompt **What can you do?** can pass through to the real backend.
Other text is still simulated. Never use this proxy to evaluate a real model.

- Mobile: 225 passing tests; API client: 59; chat domain: 26; localization: 3.
- Mobile lint, Mobile/API-client/chat-domain typechecks, package boundaries,
  and both platform exports pass.
- Regression tests cover split UTF-8 and CRLF events, preview reset, malformed
  and oversized events, wrong conversation/run IDs, unknown/private events,
  missing terminal events and reader cancellation. Transport tests verify the
  actual AG-UI request envelope, authentication, the stable client message ID,
  HTTP credit failure and no automatic replay.
- Request delivery uses the persisted user message's client ID. Confirmed
  failed/cancelled turns may be resent with a fresh ID using shared chat-domain
  retry rules. An uncertain request may only replay its original ID after a
  successful delivery check found no matching message. This preserves the
  server's duplicate protection.
- Navigation away, unmount and app background abort the client stream. They do
  not promise to stop server work; the UI explains that distinction.

### Limits

Actual paid-model latency, failures, billing settlement and provider cancellation
were not exercised. They require explicit model/turn/spend approval. HTTP access,
conflict and rate-limit error mapping and truncated-stream handling have
regression coverage; these were not all repeated as device fixtures. Account
switching and background interruption were reviewed in code but were not
manually exercised on both platforms. Citation buttons rendered; external
browser navigation was not repeated for this slice. Messages remain selectable
plain text; visual cleanup is tracked by #647, and draft handoff by #646.

Only the two provider-free capabilities exchanges remain in the normal local
database for review. All other streaming/error replies were temporary fixtures.


## Recipe draft handoff (#646) — December 7, 2026

- Validated persisted chat drafts show recipe name, revision, ABV, volume and
  ingredients. Planning or invalid data cannot open the builder.
- Opening re-reads the authenticated thread and requires the exact draft ID and
  revision before restoring account-scoped local edits. No recipe/brew picker
  was added; the assistant uses its existing tools for context.
- iOS 26.2: the deterministic revision-1 draft opened in the existing builder
  with the correct 1 gal / 10% recipe, assumption and unsaved notice. No recipe
  was saved and no model was called. Android handoff verification is pending
  the next device pass alongside #647.
- Mobile: 226 passing tests; recipe workflows: 72; localization: 3.
  Mobile lint/typecheck, workflow typecheck and package boundaries pass.
  Tests cover invalid and unknown fields, planning data, stale revision refusal,
  and isolated local edits per account and revision.
- The loopback fixture accepts an optional fourth argument containing a JSON
  file with `current` and `next` recipe data. Control modes `draft`, `draft-v2`,
  `draft-plan`, `draft-invalid`, `draft-unavailable` and `draft-saved` simulate
  draft states after a real conversation ownership check. Draft snapshots live
  only in proxy memory; builder edits remain local on the device.

## UI cleanup (#647) — December 7, 2026

- The thread is now a chat layout closer to the web: filled user bubbles on the
  right, outlined assistant bubbles on the left, citation chips, a typing row
  while streaming, and a rounded composer with a circular send/stop button and
  the credit balance below it. Refresh and conversation actions (rename,
  archive/restore, delete) moved into the header; rename is an inline card.
- The conversation list uses the header for refresh and new conversation, with
  search, Active/Archived tabs and compact rows. The access screen keeps the
  credit balance and activity, with one entry card for the assistant.
- Draft cards are compact (title, ABV, volume, revision, up to three ingredient
  lines) with one **Open draft in builder** action.
- Threads open at the newest message and keep it in view when the keyboard
  opens. Following stops when the brewer drags away from the bottom. On Android
  the scroll waits one frame, because a scroll requested before native layout
  is ignored there.
- Assistant replies use the full width. Shrink-to-fit bubbles holding wide
  Markdown tables were measured far too tall on both platforms, leaving blank
  gaps and putting the draft card out of reach.
- Android icons drawn with expo-symbols overflowed and clipped at large text,
  everywhere in the app. All icons now go through `AppSymbol`, which keeps the
  glyph inside its box at any font scale; iOS and default text are unchanged.

### iOS (iPhone 17 Pro simulator, light and dark)

- Conversation list, new conversation and empty state, sending, slow streaming
  with typing row, **Stop**, then **Check delivery** recovering the reply,
  citation chip, failed reply with **Retry**, archive with the read-only notice
  and **Restore**, rename (button and keyboard return) and delete with
  confirmation returning to the list all pass.
- On-screen keyboard: the composer sits on the keyboard, stays open after send,
  swipe-to-dismiss works and the composer returns above the tab bar.

### Android (Medium Phone API 36.1 emulator)

- At default text: conversation list, new conversation, send with streamed
  reply and citation, keyboard placement, menu sheet, rename (focuses the field
  and opens the keyboard after the menu closes) and delete with confirmation
  pass.
- At 1.3 and 2.0 font scale: chat layouts hold, and icons in chat, the brew
  details and the recipe builder render whole.
- Draft handoff (#646), against the local backend with a draft saved by an
  earlier real conversation: the thread opens at the draft card, and
  **Open draft in builder** opens the unsaved Key Lime Pie draft (OG 1.071,
  FG 0.996, 8.8% ABV, 0.95 gal) with its ingredients. Nothing was saved.

### Automated checks

- Mobile: 226 passing tests; localization: 3; Mobile typecheck passes.
- No model calls were made by these checks; streamed replies came from the
  loopback fixture, and the draft handoff used a conversation already stored
  in the local database.
