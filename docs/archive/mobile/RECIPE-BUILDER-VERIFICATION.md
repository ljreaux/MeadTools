# Mobile recipe builder verification

Tracks [#555](https://github.com/ljreaux/MeadTools/issues/555).

## Save and edit ([#628](https://github.com/ljreaux/MeadTools/issues/628))

December 5, 2026. Tested the native Expo development clients on the Android
emulator (`Medium_Phone_API_36.1`) and the iPhone 17 Pro Simulator, signed in
to a local test account against the local development server and database.
The local web app was open in a desktop browser with the same account.

| Check | Result |
| --- | --- |
| Save a new recipe, Android | Pass. A full draft (honey, water and a fruit, nutrients, stabilizers, three additives, notes) saved as a private recipe and opened its recipe page. The stored `dataV2` matched the device draft exactly, plus `version: 2` and `flags: { private: true }`, the web's save shape. Back returned to the recipe list, and the builder started a fresh recipe. |
| Name required | Pass. Submitting without a name showed **Recipe name is required.** and sent nothing. |
| Private and activity emails | Pass. Turning on Private hid the activity-email switch, as on the web. |
| Same recipe on the web | Pass. The web opened the Mobile-saved recipe as an owned private recipe with OG 1.094, 13.03% ABV and 5.908 gal, matching Mobile. |
| Edit and save changes, Android | Pass. **Edit recipe** opened the builder clean (Save Changes disabled). Honey 14.45 → 16 lb, a new name and Public saved with **Save Changes**. The web then showed the new name, honey 16 lb, OG 1.101, 13.98% ABV and 6.039 gal. The Mobile recipe page refreshed to the same values. |
| Edit on the web, open on Mobile | Pass. Honey changed to 17 lb on the web. Mobile's recipe page showed OG 1.106, and **Edit recipe** opened with honey 17 lb / 1.440 gal and no changes (Back left without a prompt). |
| Leaving with unsaved changes | Pass on Android (Back) and iOS (swipe back): **Unsaved changes** offered Discard changes, Save Changes and Keep editing. Keep editing stayed; Discard left and kept nothing; Save Changes (iOS) saved and left. |
| Unsaved changes survive a reload | Pass. After a reload the edit reopened with **Unsaved changes from your last visit were restored on this device.** and the changes in place. A successful save removed the kept copy. |
| Save as new recipe | Pass. From an edited recipe, the copy saved with the builder's values and opened its page with no leave prompt. The original kept its saved version; its unsaved rename was dropped. |
| Offline, Android | Pass. In airplane mode, Save Changes (header and the leave prompt) showed **The recipe could not be saved. Check your connection and try again. Your recipe is still on this device.** and kept the changes. Back online, the same save succeeded. |
| Expired session (401), Android | Pass. A local pass-through proxy answered recipe saves with a real 401. Save Changes and Save as New Recipe showed **Your session expired. Sign in again to save. Your recipe is still on this device.** and kept the draft. With the proxy passing requests through, the save succeeded. The proxy and its temporary git-ignored API setting were removed afterwards. |
| Recipe deleted elsewhere | Pass. With the recipe deleted while being edited, Save Changes showed **This recipe is no longer in your account. Save it as a new recipe instead.**, and Save as New Recipe saved it. |
| Save a new recipe, iOS | Pass. Saved from the header Save button and opened its recipe page. |

Not covered:

- An expired refresh token still makes `/api/auth/refresh` answer 500
  instead of 401 (seen before this change). A save in that state reports the
  generic **The recipe could not be saved** message, not the session message.
- The recipe list keeps its cached summary after an edit made on the web
  until it is refreshed.

## Recipe draft links ([#629](https://github.com/ljreaux/MeadTools/issues/629))

December 5, 2026. Same devices and setup as #628. MCP drafts were test rows
in the local database (one valid, one expired, one for another account); the
chat-style link carried a draft built with the shared draft builder.

| Check | Result |
| --- | --- |
| MCP draft link, Android | Pass. `meadtools://recipe-draft#mcp-…` opened **Recipe draft** with the draft name, the unsaved notice and the draft's warning. Honey (79.6 Brix, 7.528246 lb, 0.637542 gal) and water matched the web, as did OG 1.088, 11% ABV, FG 1.005 and 3 gal. |
| MCP draft link, iOS | Pass. Same draft and results as Android. |
| Same results as the web | Pass. The local web app opened the same link with identical ingredient values and results. |
| Edits kept on the device | Pass on Android. Honey changed to 8 lb, Back, then opening the link again showed 8 lb. The plain **Recipe Builder** still showed the new-recipe draft. |
| Link over an open builder | Pass on iOS. With **Recipe Builder** open, the link opened the draft over the recipe list: Back went to the list, and **Recipe Builder** then showed the new-recipe draft. |
| Save, iOS | Pass. **Save** prefilled **MCP Traditional**; saved as private and opened its page (OG 1.088, FG 1.005, 11% ABV, 3 gal). The stored `dataV2` matched the draft's recipe data, with the calculated nutrient inputs and loss setting the web's draft builder also saves. The draft's kept copy was removed. |
| Expired and other-account drafts, iOS | Pass. Both showed **This draft has expired or was made for another account. Ask for a new draft link.** **Back to recipes** returned to the existing recipe list. |
| Invalid link, iOS | Pass. `#mcp-not-a-uuid` showed **This draft link is invalid, unsupported or too large. Ask for a new draft link.** |
| Chat draft link (token in the link), iOS | Pass. A 2,645-character link opened from Safari showed **Link Raspberry Melomel** with its warning and assumption; honey 12.160858 lb, OG 1.091, 12% ABV and 5 gal matched the web. Hermes decoded the link. `xcrun simctl openurl` cuts links at 2,047 characters, so long links were opened from a web page instead. |
| Chat draft link, Android | Pass. The full 2,645-character link opened **Link Raspberry Melomel** with its warning and assumption; raspberry, honey and water values, OG 1.091, 12% ABV and 5 gal matched the web. |
| Save, Android | Pass. Saved the chat draft as private with its name prefilled; it opened its recipe page. The stored `dataV2` matched the link's recipe data plus the calculated nutrient inputs and loss setting the web's draft builder keeps for the same draft. The kept copy was removed. |
| Another account's draft, Android | Pass. Signed in to a second account, the first account's MCP link showed the expired or other-account message, and the first account's kept copy did not open. |
| Offline, Android | Pass. In airplane mode the link showed **The draft could not be opened. Check your connection and try again.** with **Try again**; back online, Try again opened the draft. |
| Link over an open builder, Android | Pass. With **Recipe Builder** open, the link opened the draft; Back went to the recipe list and **Recipe Builder** showed the new-recipe draft. |
| Recheck after the draft screen's lint fix, iOS | Pass. A valid MCP draft opened **Recipe draft**; `#mcp-not-a-uuid` showed the invalid-link message and another account's expired draft the expired or other-account message. **Try again** after an offline failure was not rechecked. |

Not covered:

- The **Your session expired** message (a 401 from the draft endpoint) is
  covered by unit tests only. As in #628, an expired refresh token makes
  `/api/auth/refresh` answer 500, which shows the generic **could not be
  opened** message instead.

## UI cleanup ([#630](https://github.com/ljreaux/MeadTools/issues/630))

December 5, 2026. Same devices and setup as #628.

| Check | Result |
| --- | --- |
| Results bar | Pass on iOS and Android. OG, FG, ABV and volume stay above every step and update while typing (15 lb honey and 4.7 gal water: 1.088, 0.996, 12.2%, 5.97 gal). Honey alone (OG 1.415) shows the warning mark. |
| Steps | Pass. Ingredients, Nutrients, Stabilizers, Additives and Notes open from the tabs or the Back and Next buttons. |
| Ingredient rows | Pass on iOS and Android. Rows show the name, Brix, weight and volume; empty amounts show nothing. Tapping a row opens its fields and closes the open one. |
| Row menu | Pass. iOS shows a native action sheet, Android a bottom sheet. Move up and Move down stay within Primary or Secondary and are hidden at the group's ends; Move to secondary moves the line under **Secondary ingredients**. |
| Unit picker | Pass on iOS and Android. lb → kg converted 39.224 lb to 17.792 kg. Android marks the current unit. |
| Recipe settings | Pass. The header button and the **Recipe settings** row open units, losses, scaling and Reset Recipe. |
| Dark mode | Pass on iOS. |
| Edit a saved recipe | Pass on iOS and Android. Edit opened at the Ingredients step with the edit card, and the results bar matched the recipe page. Changing the estimated FG updated the bar. |
| Save from another step | Pass on iOS and Android. **Save** in the header saved from Stabilizers and Nutrients; the header then reads **Saved** and the edit card says **Recipe updated successfully.** The recipe page showed the new FG and Back did not ask. |
| Leave prompt | Pass on iOS and Android, from the header Back and Android's system Back. **Keep editing** stayed, **Discard changes** left the saved recipe unchanged and reopened it without the edit, and **Save Changes** saved and left. Both test recipes were set back to their original FG. |
| Draft card | Pass on iOS and Android. A local test MCP draft opened **Recipe draft** with its name, unsaved notice and warning at the top of Ingredients. iOS **Save** prefilled the draft's name (cancelled). The test rows were deleted afterwards. |
| Step scroll | Pass on iOS and Android. A step opens at its top, also after scrolling far down a longer step. |

Not covered: German text in the tabs and results bar waits for translations.

## UI review ([#630](https://github.com/ljreaux/MeadTools/issues/630))

December 6, 2026. Same devices and setup as #628. Largest text sizes were
iOS **AX5** (accessibility extra extra extra large) and Android font size
2.0. Device settings were set back afterwards.

| Check | Result |
| --- | --- |
| Largest text, iOS | Pass after fixes. Ingredients (rows, an opened row), Nutrients, Stabilizers, Additives, Notes, Recipe settings and the sulfite calculator. The header Save, results bar and step tabs stop growing at 1.5× so the steps keep room to scroll. From 1.35×, side-by-side parts stack: columns, result values, Back and Next, switch labels, amount fields (the unit moves under the number), and row amounts (under the name). Labels wrap between words. |
| Largest text, Android | Pass after the same fixes: header, results bar, tabs, switches, ingredient rows, Nutrients and the Stabilizers footer. |
| Selected step tab | Pass. The tab strip scrolls the selected step into view when it opens and on each step change, also when the tabs are wider than the screen. |
| Normal text size | Pass. Layout unchanged: units sit beside their numbers and the results bar keeps one row. |
| Dark mode, Android | Pass. Ingredients, an opened row, the row menu, the unit picker, Nutrients, Stabilizers, Additives, Notes and Recipe settings. |
| Labels and roles, Android | Pass after fixes. Checked on every step from the accessibility tree: steps are tabs with the selected one marked; the results bar, result cards and calculated values each read as one summary; ingredient and additive rows read name, Brix and amounts as one button with their ⋮ menus named after the line; switches have their labels, with the inner switch hidden; segmented choices are radio buttons with the choice checked; amount fields name their line and unit; unit pickers say the current unit. **More info** read as ", More info", and the Android unit sheet read the selected unit as "✓ g". Both now read the plain label, and the selected unit is marked by its state. |
| Labels and roles, iOS | Same props as Android (checked in code). The row and unit menus are the native iOS action sheet. |
| Offline save, iOS | Pass. The API was cut by stopping a local pass-through proxy, so Metro kept running. Header **Save** showed **The recipe could not be saved. Check your connection and try again. Your recipe is still on this device.** as an alert and in the edit card, and kept the changes. **Save as New Recipe** showed the same message and kept its form (cancelled, no copy made). With the proxy back, **Save Changes** saved and the header read **Saved**. The test recipe's name was then set back. The proxy and its temporary git-ignored API setting were removed afterwards. |

Not covered:

- Live VoiceOver and TalkBack gestures (swiping through each step), which
  can't be automated here. Labels, roles and states were checked instead.
- At Android font size 2.0 the app's tab bar shortens **Recipes** and
  **Inventory**. The calculators' shared amount rows still keep the unit
  beside the number at large text. Both are outside the recipe builder.
