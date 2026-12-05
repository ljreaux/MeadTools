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
