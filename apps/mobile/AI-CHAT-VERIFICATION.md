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
