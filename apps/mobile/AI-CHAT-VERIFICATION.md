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
