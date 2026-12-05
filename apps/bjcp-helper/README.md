# BJCP Mead Style Helper

A React, TypeScript, and shadcn/ui helper for selecting a BJCP mead style and preparing competition entry information.

Created by a BJCP Certified judge. This independent helper and its author are not officially affiliated with or endorsed by the Beer Judge Certification Program (BJCP).

The **2026 guidelines** tab is the default. The original **2015 · Legacy** wizard remains available for competitions using that edition. Switching tabs preserves each helper’s state until the page is reloaded; Start over resets the 2026 form.

## 2026 helper

- Supports all 17 styles from M1A through M4F.
- Loads the shared MeadTools ingredient catalog, using the API’s independent `category2026` classifications. The legacy helper continues using the original `category` field.
- Keeps built-in basics not yet present in the shared catalog. If the request fails, times out, returns invalid data, or comes from an older API without 2026 classifications, the helper offers the bundled list and a retry button. Custom ingredients remain available.
- Bocheted honey and spirit-soaked wood are handled in Process & character rather than misclassified as experimental flavor ingredients.
- Handles pome-fruit cyser, mixed fruit, separate Metheglin and Vegetable Mead styles, fruit and spice combinations, braggot, bochet, Polish mead, wood aging, barrel aging, and experimental additions.
- Shows the reason for the suggested category and links to the official style.
- Shows style, strength, carbonation, and sweetness as separate form selections.
- Generates separate Required Info and Optional Info drafts with individual copy buttons and 255-character counts. Drafts can be shortened without automatically truncating required details. Unedited drafts follow the form; edited drafts are kept, and a form change offers the updated text instead of overwriting the edits.
- Keeps allergens in a separate Possible Allergens field. Following the 2026 entry instructions, the guidance says not to repeat ingredients already declared or required by the style. It also explains the difference between BJCP’s three sweetness levels and competition forms with five choices.
- Declares noticeable wood in Required Info at any level, as the 2026 entry instructions require; wood above a background level moves the entry to M4D or M4E.
- Groups the ingredient list by 2026 ingredient group. Searches for processes or settings handled elsewhere (smoke, icing, Brett, barrels, bochet, Polish varieties) point to the right control.
- On small screens, a bar at the bottom shows the current suggested style while the form is being filled in.
- Saves the form in the browser (`localStorage`) so it survives a reload. **Copy link** puts the mead in the URL fragment, which isn't sent to the server; opening a shared link offers to restore the mead previously saved in that browser. Saved and shared data is validated field by field before use.
- Polish mead takes strength and still carbonation from the selected variety and pre-fills the variety's typical sweetness, which stays editable because M4C still requires declaring it. Fortification with distilled spirits stays in M4C; liqueurs remain experimental.
- Checks missing specialty details before copying Required Info. Empty and over-limit fields cannot be copied.
- Uses shadcn Tabs, Card, Field, Select, Input, Textarea, Checkbox, Badge, ScrollArea, Alert, Accordion, Button, and Skeleton components, with light and dark themes.

The result is a suggestion based on the supplied ingredient groups and sensory character, not a certification that a mead meets every style parameter. In particular, the maker must confirm Polish ratios, traditional ingredients, maturation, and character; bochet additions must remain in the background. Flavor-neutral processing aids do not count as specialty ingredients. Review the complete style and the competition’s requirements before entering.

## Sources

The classification rules and original helper summaries are based on the **BJCP 2026 Mead Style Guidelines**, checked against the final PDF and the official [2026 mead guidelines](https://www.bjcp.org/style/2026/mead/) ([specialty styles continued](https://www.bjcp.org/style/2026/mead/?pg=2)). The legacy wizard retains its existing 2015 rules and descriptions.

## Development

Run these commands from the monorepo root. Use Node.js 22.12 or newer.
Run `npm run typecheck --workspace @meadtools/bjcp-helper` for the standalone typecheck.
See [migration and deployment](../../docs/bjcp-helper-migration.md) for provenance, hosting, and cutover status.

```bash
npm ci --legacy-peer-deps
npm run dev --workspace @meadtools/bjcp-helper --
npm run build --workspace @meadtools/bjcp-helper
npm run lint --workspace @meadtools/bjcp-helper
npm test --workspace @meadtools/bjcp-helper
```

The classification and entry generation are independent of React in `src/lib/mead2026/classify.ts`; the style catalog and ingredient groups are in `src/lib/mead2026/styles.ts`. Regression tests cover the category changes, specialty combinations, aging, and entry declarations.

## Ingredient API rollout

The shared classifier and versioned catalog are implemented in [MeadTools PR #621](https://github.com/ljreaux/MeadTools/pull/621), following [MeadTools #620](https://github.com/ljreaux/MeadTools/issues/620). Release this helper after that backend release. The client expects a `category2026` field and uses the bundled fallback until a compatible API is available.

The deployed helper origin is `https://bjcp-mead-style-helper.netlify.app`.
The production API defaults to `https://meadtools.com`; use
`VITE_MEADTOOLS_API_URL` to override it at build time. Before enabling hosted
chat, the MeadTools operator must configure the exact helper origin, backend
credentials and quotas, apply the backend migrations, and enable the database
chat switch. Setting environment variables alone does not enable chat. See the
[MeadTools rollout checklist](https://github.com/ljreaux/MeadTools/blob/preview/docs/bjcp-rollout.md).

To use an existing local MeadTools server, start this helper with `VITE_MEADTOOLS_API_URL=http://localhost:3000 npm run dev --workspace @meadtools/bjcp-helper --`. The default is `https://meadtools.com`. Shared catalogs are validated before use, cached for 15 minutes, and do not refresh on window focus. Selection names are matched without case differences so catalog label capitalization cannot add duplicate selections.

## Anonymous BJCP chat

The floating **Ask about your mead** bubble uses MeadTools’ anonymous 2026 classification service. Chat stays available alongside the form. Closing and reopening it preserves the conversation and unsent draft until the page is reloaded. Press Enter to send or Shift+Enter for a new line.
The helper stays static: no model keys, provider calls, account tokens, or server
credentials are bundled in the frontend. Chat does not modify form selections.
**Ask about this mead** on the suggested-style card opens chat with a description
of the current form selections in the composer; nothing is sent until the user
presses Send.

For the approved local integration, use:

```bash
VITE_MEADTOOLS_API_URL=http://localhost:3000 npm run dev --workspace @meadtools/bjcp-helper -- --host localhost --port 5173 --strictPort
```

The helper must be opened at `http://localhost:5173`, which is a different origin
from `http://127.0.0.1:5173`. The MeadTools operator owns backend enablement and
the exact allowed-origin list. The local-only `.env.development.local` sets the
public API base URL; no provider key belongs in a `VITE_` variable.

- The first send creates a session using a bodyless `POST /api/bjcp/chat/sessions`.
- Turns use `POST /api/bjcp/chat/turns`, the returned bearer token, and
  `{requestId: crypto.randomUUID(), message}`. Tokens and transcripts stay in
  browser memory and are not restored on reload.
- The UI shows the service’s remaining-turn count: one initial description and
  two follow-ups. Sessions expire after 30 minutes. New conversations are manual
  and remain subject to backend quotas; the UI never renews a session to bypass
  a limit.
- A failed turn retains its original request ID and message. Retry is explicit,
  respects `Retry-After`, and never creates a duplicate user bubble. In-progress
  or uncertain results are not automatically replayed.
- Expiration, unavailable service, origin rejection, invalid requests, context
  limits, usage limits, and network failures have clear UI states. Rejected
  400/413 messages can be edited; uncertain requests keep their ID for retries.
- Replies and clarification questions use Streamdown Markdown rendering inside
  shadcn Message and Bubble components. Only official HTTPS BJCP links become
  clickable; raw HTML and embedded images are disabled.
- The regular 2026 form and 2015 legacy tab remain available during chat failures.

The integration contract belongs to MeadTools:
[`docs/bjcp-classification.md`](https://github.com/ljreaux/MeadTools/blob/preview/docs/bjcp-classification.md).
Paid live checks require separate approval; normal automated tests use fake
responses and never call a model provider.
