# Tablet verification

Tracking: [#686](https://github.com/ljreaux/MeadTools/issues/686) (parent
[#633](https://github.com/ljreaux/MeadTools/issues/633)). This records local
device checks of tablet support. Keep credentials, tokens, account
screenshots and raw backend responses out of the evidence.

## Environment — December 13, 2026

- Code: branch `633-mobile-tablets`, based on `preview` at `28f8cb2b`, one
  commit per child issue (#676 to #686).
- Backend: local development server and database, signed in with the local
  test account.
- iPad: iPad Pro 13-inch (M5) Simulator, iPadOS 26.2, debug dev client
  built from the branch with `ios.supportsTablet` on.
- Android tablet: Pixel Tablet emulator (`Pixel_Tablet_API_36.1`), Android
  16, 2560 × 1600 at 320 dpi (1280 × 800 dp), debug dev client.
- Phones: iPhone 17 Pro Simulator (iOS 26.2) and the `Medium_Phone_API_36.1`
  emulator (Android 16, 1080 × 2400), debug dev clients.
- Phone baseline: a second Metro server on port 8082 served `preview` at the
  same commit, and the branch was served on port 8081, so each phone screen
  was captured from both bundles in the same dev client and compared pixel
  by pixel.
- Test data added locally: two gravity readings on a seeded brew (one added
  from the Android tablet with the keyboard only) and one private recipe
  saved from the tablet builder.

## Window sizes

Window classes come from the window's width, never the device: compact below
600, medium 600 to 839, expanded from 840 (points on iOS, dp on Android).
Only expanded windows show a list beside its item.

| Window | Class | Result |
| --- | --- | --- |
| iPad Pro 13-inch portrait (1032 pt) | expanded | Pass. List and detail side by side; the builder in two columns. |
| iPad Pro 13-inch landscape (1376 pt) | expanded | Pass, with the sidebar shown and hidden. With the sidebar beside the content, the tab's content moves over as a whole and the list and detail fill the rest. |
| iPad window resized to about 570 pt | compact | Pass. The phone layout: one column, tab bar, back buttons. |
| iPad window resized to about 870 pt | expanded | Pass, after a fix: iPadOS put the window controls over the list pane's title in a window smaller than the screen; the title now sits below them, in line with the detail header. Full-screen windows are unchanged. |
| Pixel Tablet landscape (1280 dp) | expanded | Pass. |
| Pixel Tablet portrait (800 dp) | medium | Pass. Stacked, with the content capped; the builder in one column with its state kept across rotation. |
| Pixel Tablet freeform window, 558 dp | compact | Pass. The phone layout. |
| Pixel Tablet freeform window, 900 dp, then 700 dp | expanded, then medium | Pass. Split at 900 dp; shrinking to 700 dp kept the open brew, stacked with a back button. The app did not restart. The freeform settings were removed afterwards. |
| iPad mini (A17 Pro) | — | Not run: simulator access for it was not granted during this work. Its widths (744 pt portrait, 1133 pt landscape) were covered by resizing the iPad Pro window across both breakpoints, and the window-class tests include 744. |

## Phones unchanged

| Check | Result |
| --- | --- |
| Android phone: sign-in, brew list, brew detail, add entry, tools, ABV calculator, recipes, inventory, account | Pass. Identical to `preview` except the status bar clock. Captured again after the last change on December 13. |
| iPhone 17 Pro: sign-in, brew list, brew detail, recipes, tools, inventory, account | Pass. Identical to `preview` except the status bar clock and the floating tab bar's glass, which refracts the content scrolling under it. |
| iPhone orientation | Pass. The prebuilt `Info.plist` keeps iPhone at portrait and portrait upside down; only `UISupportedInterfaceOrientations~ipad` lists all four. |

## Flows on tablets

| Flow | iPad Pro 13-inch | Pixel Tablet |
| --- | --- | --- |
| Sign-in | Pass | Pass. Fields and Login stay above the keyboard. |
| Brews: list beside detail, switching brews, back to the empty pane | Pass | Pass |
| Entries and the outbox | Pass. Add entry opens as a wide sheet with its form capped. | Pass. A gravity entry saved offline while split showed as waiting in both panes, and both updated when it synced. |
| Change stage | Not run | Opened beside the list and laid out; no stage was changed. |
| Bottling | Pass. The bottling sheet over the split, form capped. Cancelled without saving. | Pass. Form capped; the bottle count field stays above the keyboard. Left without saving. |
| Brew QR code and QR scanner | QR code sheet: pass, its column follows the sheet's width. The Simulator has no camera for the scanner. | Pass. Camera in landscape, portrait and through rotation. |
| Charts, photos and sharing | Pass. The share sheet opens as a popover. | Pass. The photo picker and charts through rotation. |
| Recipes: list beside detail, public brews on a recipe | Pass | Pass |
| Recipe builder | Pass. Two columns in portrait and landscape, results updating while inputs change, focus in the results column. | Pass. Two columns in landscape, one in portrait with state kept, the keyboard in both columns; a saved private recipe matched the builder. |
| Calculators | Pass. Capped and centered in both orientations. | Pass |
| Inventory: stock and finished meads beside their lists; Equipment, Storage & categories and Costs at full width | Pass. Back from Costs returns to the list with the item still selected. | Pass |
| Hydrometers: devices, device detail, Open brew | Pass. Open brew from Tools opens the brew beside the Brews list. | Not run |
| AI chat: overview, conversations, a thread and its composer | Pass. Thread and composer share the capped column. No message was sent. | Not run |
| Account | Pass | Pass |
| German | Pass. The sidebar and floating tab bar labels (Ansätze, Rezepte, Werkzeuge, Bestand, Konto) fit. The new placeholder strings show in English until Weblate translates them. | Not run |

## Pointer and hardware keyboard

Recorded on [#685](https://github.com/ljreaux/MeadTools/issues/685#issuecomment-7684877368).

| Check | Result |
| --- | --- |
| Android: Tab and arrow keys move focus through the list and detail | Pass. A 2 pt outline shows the focused control; touching the screen clears it. |
| Android: Enter activates the focused control | Pass. Opened a brew beside the list, opened Add entry, and saved a gravity reading with the keyboard alone. |
| Android: Escape on a sheet | Doesn't close it; Back and the header's back button do. |
| iPad: typing with the Simulator's hardware keyboard in the builder, entry and sign-in forms | Pass |
| iPad pointer | Taps stand in for clicks in the Simulator. Native controls (tab bar, sidebar, header buttons) keep their own pointer effects; app buttons have no hover state. |
| Keyboard shortcuts | Not added. A spike built and loaded, but it couldn't be verified and needs native code on both platforms. |

## Checks

Run on the final commit:

- `npm test --workspace @meadtools/mobile`, including window classes, content
  width and split routes (which list a path belongs to, what stays selected
  behind sheets and full-width screens, and when opening an item pushes,
  replaces or unwinds).
- `npm run mobile:typecheck`, `npm run mobile:lint`, `npm run test:i18n`
- `@meadtools/design-tokens` tests (the content-width tokens).
- `expo export` for iOS and Android with `EAS_BUILD_PROFILE=preview`.

## Not covered

- iPad mini: see above.
- Real devices: an iPad and an Android tablet once tester builds exist
  ([#662](https://github.com/ljreaux/MeadTools/issues/662)) or in
  [#665](https://github.com/ljreaux/MeadTools/issues/665).
- iPad Split View with a second app and Android split screen with a second
  app. Resized iPad windows and Android freeform windows exercised the same
  widths.
- App Store upload validation for the iPad build and store screenshots
  ([#666](https://github.com/ljreaux/MeadTools/issues/666)).
- German on the Android tablet, and German for the strings added here, which
  arrive through Weblate after merge.
- Free and expired accounts in Inventory: none exist in the local database.
