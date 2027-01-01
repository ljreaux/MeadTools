# MeadTools Mobile tablet plan (draft for review)

> Implementation plan. Status and open questions below describe the original work. The app now uses [window classes](../../../apps/mobile/src/layout/window-class.ts) and a [split layout](../../../apps/mobile/src/layout/split-layout.tsx). See the [tablet verification record](../mobile/TABLET-VERIFICATION.md).

Status: December 5, 2026. No app code has changed. Decision: the first store
release includes tablets, so both tiers are launch scope. The parent issue is
#633 (Mobile parity 13: Tablets). It follows the other parity areas, so its
child issues are created when work on the area starts. The child drafts below
are the starting point for them.

## Summary

- **Android tablets already run the app in landscape.** The Android build
  targets SDK 36. On Android 16, tablets ignore the `portrait` lock. So the
  layout work in the Usable tier helps Android whatever we decide about iPad.
- **Turning on iPad support is close to one-way.** Apple rejects an update that
  drops a device family it already supported. The only way back is a new app
  with a new bundle ID. Turn it on only once the Usable tier passes.
- **`requireFullScreen` is not a real option.** Apple deprecated
  `UIRequiresFullScreen` in iPadOS 26. Apps built with the iOS 27 SDK can no
  longer use it to opt out of resizing. Plan for all orientations and resizable
  windows on iPad.
- **Estimates:** Usable tier about 8–12 developer days (one Expo build round).
  Tablet-first tier about 25–35 developer days on top. Details below.

## What is true today

Checked on `preview` at `32f7505a`, with the generated native projects from the
main checkout.

| Item | Today |
| --- | --- |
| iOS device family | `TARGETED_DEVICE_FAMILY = 1` (iPhone only); `app.json` has no `ios.supportsTablet` |
| Orientation | `"orientation": "portrait"`. iOS `UISupportedInterfaceOrientations` = Portrait, PortraitUpsideDown; Android `android:screenOrientation="portrait"` |
| `UIRequiresFullScreen` | `false` (Expo's default) |
| Android target SDK | 36 (`targetSdkVersion:'36'` in the built debug APK; it comes from React Native 0.86's version catalog through Expo's root-project plugin) |
| Tabs | `NativeTabs` (`expo-router/unstable-native-tabs`), five tabs |
| Width limits | None in the app shell. `CalculatorScreen` (`src/components/calculator-ui.tsx`) wraps 22 screens; `useRecipeStyles` (`src/components/recipe-view.tsx`) styles the recipe screens. About 18 screens use their own `ScrollView`/`FlatList`: brews list and detail, recipes list and detail, inventory, account, tools index, yeasts, and every modal (`add-entry`, `edit-entry`, `bottling`, `new-brew`, `brew-settings`, `brew-qr`, `scan-brew`, `change-stage`, `recipe-snapshot`). Only sign-in (`maxWidth: 420`) and the QR code (`maxWidth: 320`) cap width. |
| Modals | 11 `presentation: "modal"` routes in `src/app/(app)/_layout.tsx` |
| Charts | `src/charts/time-series-chart.tsx` sizes itself with `onLayout`, so it should re-measure on rotation. Not yet tested on a tablet. |
| Camera | `expo-camera` `CameraView` for QR scanning (`scan-brew`); `expo-image-picker` for brew photos |
| Keyboard | `useAndroidKeyboardInset` in `CalculatorScreen`; iOS uses `automaticallyAdjustKeyboardInsets` |

### What the Expo settings generate (from `@expo/config-plugins` source)

- `ios.supportsTablet: true` sets `TARGETED_DEVICE_FAMILY` to `1,2`.
- If tablets are on and `ios.requireFullScreen` is false (the default), Expo
  writes `UISupportedInterfaceOrientations~ipad` with all four orientations. It
  also sets `UIRequiresFullScreen` to false. The top-level `orientation` still
  applies to iPhone. So iPhone stays portrait and iPad rotates freely without
  extra config. Expo forces all four iPad orientations because App Store upload
  fails (ITMS-90474) when an iPad app supports multitasking with fewer.
- `ios.requireFullScreen: true` would write `UIRequiresFullScreen = true`. That
  only locks iPad orientation on iPadOS 18 and earlier (see below).
- The top-level `orientation` writes `android:screenOrientation`. Phones keep
  honoring it.

## Platform rules checked

### Can an app drop iPad support after an iPad build ships? No, not in place.

- Apple's Technical Q&A QA1623 (archived, last updated 2012) says App Store
  uploads are refused when an update runs on fewer devices than the live
  version. The validation error says bundles must keep supporting devices they
  supported before. The routes it offers: keep supporting the device, raise the
  minimum OS so old devices drop out, or remove the app and publish it again
  under a new bundle ID. Existing users would have to get the new app as new
  customers.
  <https://developer.apple.com/library/archive/qa/qa1623/_index.html>
- Apple's current pages on `UIDeviceFamily` and App Store Connect uploads did
  not load in a fetch, so this is not confirmed from a 2026 page. Developer
  Forums threads from 2021–2025 report the same rejection (for example
  <https://developer.apple.com/forums/thread/701706> and
  <https://developer.apple.com/forums/thread/778418>). Treat it as current.
- Related: App Review guideline 2.4.1 says iPhone apps should run on iPad
  whenever possible. An iPhone-only app still installs on iPad in compatibility
  mode, and reviewers may test it there. So the app must at least work in that
  mode even if we never turn on iPad support.
  <https://developer.apple.com/app-store/review/guidelines/#hardware-compatibility>

### Is `requireFullScreen` a way to keep iPad in portrait? Only on old iPadOS.

- `UIRequiresFullScreen` is deprecated as of iOS/iPadOS 26.0.
  <https://developer.apple.com/documentation/bundleresources/information-property-list/uirequiresfullscreen>
- On iPadOS 26 with Windowed Apps (and with Stage Manager), the key no longer
  gives full screen. The system keeps one scene size, lets other apps share the
  screen, and scales the app when the window is resized. It does not visually
  rotate the scene.
- TN3192 says the key will be ignored in a future release. Starting with iOS 27
  and iPadOS 27, apps built with the iOS 27 SDK that set it are resized in
  steps instead of opted out. iOS 27 also requires a launch screen for App
  Store submission (the app already has an Expo splash/launch screen).
  <https://developer.apple.com/documentation/technotes/tn3192-migrating-your-app-from-the-deprecated-uirequiresfullscreen-key>
- The Expo v57 docs still describe `ios.requireFullScreen` only as opting out of
  Slide Over and Split View, with a default of `false`. `ios.supportsTablet`
  defaults to `false`. <https://docs.expo.dev/versions/v57.0.0/config/app/>.
  The `expo-screen-orientation` page still suggests `requireFullScreen` for
  orientation locks on iPad
  (<https://docs.expo.dev/versions/v57.0.0/sdk/screen-orientation/>). That
  advice predates the iPadOS 26 change.

**Decision proposed:** support all orientations on iPad and leave
`requireFullScreen` unset. Size layouts by window width, never by
`Platform.isPad`, because an iPad window can be as narrow as a phone.

### Does Android 16 ignore the portrait lock on tablets for SDK 36 apps? Yes.

- For apps targeting API 36, Android 16 ignores orientation, resizability and
  aspect-ratio restrictions on displays with smallest width ≥ 600dp. The
  ignored settings are `screenOrientation`, `resizeableActivity`,
  `minAspectRatio`, `maxAspectRatio` and `setRequestedOrientation()`. Apps
  fill the window, with no pillarboxing.
  <https://developer.android.com/about/versions/16/behavior-changes-16>
- Exceptions: games (by `android:appCategory`), screens under 600dp, and users
  who pick the app's default in the system aspect-ratio settings.
- There is a temporary opt-out: the manifest property
  `android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY`. Android
  removes it for apps targeting API 37. Even under the opt-out, Android says an
  API 36 app can't lock orientation on large displays. Don't rely on it.
  <https://developer.android.com/guide/practices/device-compatibility-mode>
- MeadTools Mobile targets 36, so a Pixel Tablet or Galaxy Tab on Android 16
  already shows every screen in landscape and in resizable windows. Google
  Play's target-API page lists API 36 as required for new apps and updates
  from August 31, 2026, so staying on 35 is not an option.
  <https://developer.android.com/google/play/requirements/target-sdk>

## Proposed section for `docs/plans/mobile-features.md`

Add after area 12. Both tiers ship with the first store release (decision of
December 5, 2026).

```markdown
### 13. Tablets (#633)

Android tablets already rotate and resize: the app targets SDK 36, and Android
16 ignores `orientation: portrait` on screens 600dp and wider. iPad support is
off today (`TARGETED_DEVICE_FAMILY = 1`). Once an iPad build ships, Apple won't
accept an update that removes it, so it is turned on only after the Usable tier
passes. `ios.requireFullScreen` is not used: Apple deprecated
`UIRequiresFullScreen` in iPadOS 26, and the iOS 27 SDK no longer uses it to
opt out of resizing. Layouts size by window width, not device type, because
iPad and Android windows can be phone-narrow.

**Usable on tablets**

- `ios.supportsTablet: true`; iPhone stays portrait, iPad supports all
  orientations and resizable windows (Expo's default with `requireFullScreen`
  unset)
- Shared content-width cap in `CalculatorScreen`, `useRecipeStyles` and the
  screens and modals with their own scroll views
- Tablet checks in both orientations and in split or resized windows on an iPad
  and an Android 16 tablet: modals, charts, QR camera, photo picker, keyboard
  (on-screen, floating, hardware), English and German
- iPad 13-inch App Store screenshots (and tablet screenshots for Google Play)

**Built for tablets**

- Width breakpoints and a list/detail split layout for Brews, Recipes and
  Inventory, keeping today's routes and deep links
- Two-column recipe builder (designed into area 7, not retrofitted)
- Tablet navigation: iPad tab bar or sidebar behavior and an Android navigation
  rail where `NativeTabs` allows it
- Pointer (hover, context menus) and hardware-keyboard support (focus order,
  Return to submit, Escape to dismiss, shortcuts)
```

## Draft parent issue (superseded by #633)

#633 was created from this draft, in the parity-area format: one slice list,
one PR, launch scope. The draft below is kept for reference.

**Title:** Mobile parity 13: Tablets (iPad and Android tablets)

```markdown
## Goal

MeadTools Mobile works well on iPads and Android tablets. First it is usable
(Usable tier, before the first store release). Then it uses the larger screen
(Tablet-first tier).

Part of the Mobile parity plan in [`docs/plans/mobile-features.md`](https://github.com/ljreaux/MeadTools/blob/preview/docs/plans/mobile/FEATURES.md) (area 13).

## Why now

- Android tablets already show the app in landscape. The app targets SDK 36,
  and Android 16 ignores `screenOrientation`, `resizeableActivity` and aspect
  ratio limits on screens 600dp and wider
  ([behavior change](https://developer.android.com/about/versions/16/behavior-changes-16)).
  The opt-out property goes away at API 37.
- iPad support is off (`TARGETED_DEVICE_FAMILY = 1`). Once an iPad build is on
  the App Store, updates can't remove it
  ([QA1623](https://developer.apple.com/library/archive/qa/qa1623/_index.html)).
  So the switch flips only after the Usable tier checks pass.
- `ios.requireFullScreen` is not a way out. `UIRequiresFullScreen` is
  deprecated in iPadOS 26, and the iOS 27 SDK no longer uses it to opt out of
  resizing
  ([TN3192](https://developer.apple.com/documentation/technotes/tn3192-migrating-your-app-from-the-deprecated-uirequiresfullscreen-key)).

## Usable tier

- [ ] #TBD Shared content-width cap
- [ ] #TBD Tablet layout audit: modals, charts, camera, keyboard
- [ ] #TBD Turn on iPad support (all iPad orientations)
- [ ] #TBD Tablet verification and store screenshots

## Tablet-first tier

- [ ] #TBD Responsive foundation: breakpoints and split layout
- [ ] #TBD Brews list/detail split view
- [ ] #TBD Recipes list/detail split view
- [ ] #TBD Inventory list/detail split view
- [ ] #TBD Two-column recipe builder
- [ ] #TBD Tablet navigation (iPad tab bar or sidebar, Android navigation rail)
- [ ] #TBD Pointer and hardware-keyboard support
- [ ] #TBD Tablet-first verification and screenshot refresh

**Not in this area.** Landscape on phones (phones stay portrait); a separate
iPad-only or Mac Catalyst build; Apple Pencil input.

## Delivery

Two pull requests to `preview`, one per tier, each with one commit per child
issue (one Expo build round per tier). The Usable tier lands before the first
store release. The Tablet-first tier can land after it. The two-column recipe
builder can instead ship inside area 7 (#555) if the builder is still being
built.

## Exit criteria

- Usable: no clipped, stretched or overlapping UI on an iPad (13-inch and mini)
  or an Android 16 tablet, in portrait, landscape and split or resized windows.
  Phone layouts are unchanged and phones stay portrait.
- Usable: iPad screenshots meet App Store Connect's 13-inch requirement.
- Tablet-first: Brews, Recipes and Inventory show list and detail side by side
  at wide widths and fall back to the phone stack when narrow. Deep links and
  the back button still land on the right screen.
- Results recorded in `docs/archive/mobile/TABLET-VERIFICATION.md`, like
  `OUTBOX-VERIFICATION.md`.
- English strings follow the translation workflow; German comes through
  Weblate. Check German labels in wide layouts too.
- Mobile tests and typecheck cover new logic (breakpoint and split-layout
  helpers).
```

### Draft child issues: Usable tier

**1. Shared content-width cap**

```markdown
Cap readable content width on wide windows so forms, cards and lists don't
stretch edge to edge.

- Add one shared width token (for example ~640–720pt for forms, wider for
  lists) in `@meadtools/design-tokens` or the mobile theme, and a small
  `ContentWidth` wrapper or `useContentWidth()` helper.
- Apply it in `CalculatorScreen` (`src/components/calculator-ui.tsx`, 22
  screens) and `useRecipeStyles` (`src/components/recipe-view.tsx`).
- Apply it to the screens with their own scroll views: brews list and detail,
  recipes list and detail, inventory screens, account, tools index, yeasts.
  Also the modals: add-entry, edit-entry, bottling, new-brew, brew-settings,
  brew-qr, scan-brew, change-stage, recipe-snapshot. Then the sign-in screen
  can drop its own `maxWidth`.
- Centered content keeps full-bleed backgrounds and sticky headers
  (`stickyHeaderIndices`) working.
- Phone widths render exactly as today.
```

**2. Tablet layout audit: modals, charts, camera, keyboard**

```markdown
Find and fix what breaks when the window is wide, rotates or is resized.

- Modals: the 11 `presentation: "modal"` routes appear as sheets on iPad.
  Check their size, the keyboard inside them, and dismissal by swipe and
  button. Check Android tablet modals full screen and in a resized window.
- Charts (`src/charts/time-series-chart.tsx`): re-measure on rotation and
  window resize; the axis and legend stay readable at wide widths; no runaway
  point spacing.
- QR scanner (`scan-brew`, `expo-camera`): camera preview orientation and
  aspect ratio in landscape and in a resized window on iPad and Android
  tablet. The scan target stays centered.
- Photo picker (`expo-image-picker`): the picker and camera open correctly on
  iPad, which uses a popover or sheet.
- Keyboard: iPad floating and split keyboards, hardware keyboard (no on-screen
  keyboard), Android tablet `adjustResize` with
  `useAndroidKeyboardInset`. Focused fields stay visible in landscape, where
  less height is left.
- Rotation and resize keep state: typed form input, scroll position and outbox
  drafts survive. Android's `configChanges` already avoids activity restarts.
  Confirm nothing resets.
- Lists with fixed column assumptions (`brews/index.tsx` uses `fontScale`
  only) still look right at 1,000+ points wide.
```

**3. Turn on iPad support**

```markdown
- `app.json`: `"ios": { "supportsTablet": true }`. Leave `requireFullScreen`
  unset. Keep top-level `"orientation": "portrait"` so iPhone stays portrait.
- Confirm prebuild output: `TARGETED_DEVICE_FAMILY = "1,2"`,
  `UISupportedInterfaceOrientations~ipad` with all four orientations,
  `UIRequiresFullScreen` false. Confirm App Store upload validation passes
  (no ITMS-90474).
- iPad dev client and preview builds (`npm run mobile:ios` with an iPad
  simulator; EAS preview profile).
- Decide Mac availability (iPad apps on Apple silicon Macs) in App Store
  Connect.
- Land this child last in the tier PR, after children 1–2 pass. Once an iPad
  build ships, this can't be undone.
```

**4. Tablet verification and store screenshots**

```markdown
- Devices: iPad Pro 13-inch and iPad mini simulators on the current iPadOS;
  an Android 16 (API 36) tablet emulator (for example Pixel Tablet). A real
  iPad and Android tablet if available.
- For each: portrait, landscape, split/resized windows (iPad Windowed Apps or
  Split View; Android split screen and freeform or desktop windowing where
  available). English and German. Check the sign-in, brews, brew entry and
  outbox, bottling, recipes, calculators, inventory, QR and account flows.
- Record results in `docs/archive/mobile/TABLET-VERIFICATION.md`.
- App Store screenshots for the iPad 13-inch display (2064 × 2752 or
  2048 × 2732 portrait, or the landscape sizes). App Store Connect requires them
  when the app runs on iPad. Coordinate with store setup in area 1 (#549).
- Google Play tablet screenshots for the listing (7-inch and 10-inch). Check
  current Play Console requirements when preparing them.
```

### Draft child issues: Tablet-first tier

**5. Responsive foundation: breakpoints and split layout**

```markdown
- A `useWindowClass()` hook from `useWindowDimensions()`: compact (< 600dp),
  medium (600–839dp), expanded (≥ 840dp), following Material's window size
  classes. Use it on both platforms. Unit-test it.
- A shared `SplitLayout` (list pane + detail pane, empty-detail placeholder)
  for Expo Router stacks: at expanded widths the tab's `_layout` renders the
  list beside the selected route; at compact widths it falls back to today's
  stack. Routes (`/brews/[id]`, `/recipes/[id]`, `/inventory/[stockId]`) and
  deep links stay the same.
- Crossing a breakpoint (rotation, window resize) keeps the selected item and
  any unsaved input.
- Spike first: confirm the approach works with `NativeTabs` and native stack
  headers on both platforms before the three area children.
```

**6. Brews list/detail split view**

```markdown
- Brews tab: list on the left, brew overview and timeline on the right at
  expanded widths. Selecting a brew updates the detail without pushing.
- Brew modals (add entry, change stage, bottling, settings) still open as
  sheets over the split view.
- Outbox pending/sync states show in both panes.
```

**7. Recipes list/detail split view**

```markdown
- Recipes tab: list beside recipe detail (cover, ingredients, targets,
  nutrients, stabilizers, costs).
- Recipe snapshot and print/share actions work from the detail pane.
```

**8. Inventory list/detail split view**

```markdown
- Inventory: stock list beside stock detail (`[stockId]`), finished meads
  beside mead detail (`mead/[meadId]`). Organization and equipment pages use
  the same pattern where it fits.
```

**9. Two-column recipe builder**

```markdown
- At expanded widths: inputs (ingredients, volumes, yeast, nutrients,
  stabilizers, additives) in one column, live results (gravity targets, ABV,
  nutrient schedule, costs) in the other, sticky as the inputs scroll.
- Best built into the recipe builder (area 7, #555) as it is written. Track
  here only if the builder already shipped single-column.
- Optional follow-on: the same two-column pattern for long calculators
  (nutrients, stabilizers) via `CalculatorScreen`.
```

**10. Tablet navigation**

```markdown
- iPad: check how `NativeTabs` renders on iPadOS 26 (tab bar placement,
  whether a sidebar-adaptable mode is exposed). Adopt the sidebar if Expo
  Router supports it; otherwise keep tabs and record the gap.
- Android: Material guidance puts a navigation rail on medium and expanded
  widths. Check whether `NativeTabs` can render a rail; if not, decide
  between keeping bottom tabs and a JS rail for expanded widths.
- Keep the five-tab structure and labels; German labels must fit.
```

**11. Pointer and hardware-keyboard support**

```markdown
- Pointer: hover states on pressable rows and buttons (`Pressable`
  `onHoverIn`/`onHoverOut`), iPad pointer effects where native controls
  provide them, long-press menus also reachable by right/secondary click.
- Keyboard: logical focus order through forms, Return moves to the next field
  or submits, Escape (or Cmd-.) dismisses sheets, arrow keys move through
  lists in split views.
- Shortcuts (for example Cmd-N new entry, Cmd-F search): React Native has no
  built-in key-command API on iOS, so this needs a vetted library or a small
  Expo native module. Spike and decide; may be cut from the tier.
- Android: hardware-keyboard focus navigation and visible focus indicators.
```

**12. Tablet-first verification and screenshot refresh**

```markdown
- Re-run the tablet matrix from child 4 with split views, navigation and
  pointer/keyboard checks. Update `TABLET-VERIFICATION.md`.
- Refresh iPad and Play tablet screenshots to show split views.
```

## Effort estimates

Developer days for one person who knows the codebase. They include tests,
verification, the recorded results, and one Expo build round per tier. German
review time in Weblate is not included.

| Usable tier | Days |
| --- | --- |
| 1. Shared content-width cap (2 wrappers + ~18 screens/modals) | 2–3 |
| 2. Layout audit and fixes (modals, charts, camera, keyboard, rotation state) | 3–4 |
| 3. Turn on iPad support (config, prebuild, iPad dev and preview builds) | 0.5–1 |
| 4. Verification matrix and store screenshots | 2–3 |
| **Total** | **~8–12 (about 2–2.5 weeks)** |

| Tablet-first tier | Days |
| --- | --- |
| 5. Breakpoints and `SplitLayout` with Expo Router (incl. spike) | 3–5 |
| 6–8. Brews, Recipes, Inventory split views (first ~4, then ~2–3 each) | 8–10 |
| 9. Two-column recipe builder (less if built into #555 from the start) | 3–5 |
| 10. Tablet navigation (depends on what `NativeTabs` exposes) | 2–5 |
| 11. Pointer and keyboard (shortcuts may need a native module) | 4–6 |
| 12. Verification and screenshot refresh | 2–3 |
| **Total** | **~25–35 (about 5–7 weeks)** |

What could move the estimates:

- **Lower:** most screens already go through `CalculatorScreen` or
  `useRecipeStyles`, so the width cap is mostly one change. Charts already
  measure with `onLayout`.
- **Higher:** camera preview orientation bugs in `expo-camera` on iPad,
  `NativeTabs` not exposing a sidebar or rail, Expo Router split-view state
  across breakpoint changes, and iOS key commands needing native code. Each has
  a spike in its child issue.
- **Dependencies:** iPad screenshots depend on store setup (#549). The
  two-column builder depends on the recipe builder (#555). Android tablet
  checks need a tablet emulator (an API 36 tablet AVD).

## Decisions

Decided December 5, 2026:

- Tablets are parity area 13 (#633). Both tiers ship with the first store
  release.
- iPad supports all orientations, with `requireFullScreen` unset. Phones stay
  portrait. (#633 states this.)

Still open:

- Mac availability for the iPad app on Apple silicon Macs (decided in #633's
  iPad-support slice).
- Adding area 13 to `docs/plans/mobile-features.md`, in the next Mobile slice PR.
