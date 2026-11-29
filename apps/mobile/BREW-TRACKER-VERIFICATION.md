# Brew tracker verification

Tracking: [#553](https://github.com/ljreaux/MeadTools/issues/553) (Mobile
parity 5: Brew tracker parity). Each child issue is checked on a device and
on the web before its commit. Keep credentials, tokens and account
screenshots out of the evidence.

## Environment — November 24, 2026

- Code: branch `553-mobile-brew-tracker` from `preview` at `ddb0fe1c`.
- Backend: local development server (webpack) and the local database, the
  seeded local user account.
- iOS: iPhone 17 Pro Simulator (iOS 26.2), the SDK 57 development client
  from November 14 (no native changes since), Metro on this branch. That
  client does not open on the iOS 27 simulator (it exits at launch), so the
  iOS 26.2 runtime was used.
- Android: Medium Phone API 36.1 emulator, a development client rebuilt
  from this branch's generated project on November 24 (includes the #581
  back fix), Metro on this branch through `adb reverse`. For offline checks
  the API went through the emulator's network (a temporary git-ignored
  `.env.development.local` pointing at the dev server's LAN address,
  removed afterward), so airplane mode cut the API but not Metro.

## #595 Shared stage warnings and prerequisites

Records used: "Mead Wiki Simple Trad Metric Equipment Test Brew" (Primary,
linked recipe, Water and Honey logged) and "Unlinked Test Brew" (Primary, no
recipe, OG 1.100). Records added during the checks, kept for inspection:

- Mead Wiki brew (iOS): OG 1.100, yeast (Fermentis SafAle US-05, 2.11 g),
  FG 1.030 (deliberately far from the 1.012 estimate), current volume 5 gal;
  stage changes Primary → Secondary (web) and Secondary → Primary (Android).
  It is back in Primary.
- Unlinked Test Brew (Android): FG 1.002, current volume 5 gal and manual
  yeast EC-1118 5 g (the last two recorded offline). It is still in Primary.
- The server adds a hidden ABV-estimate gravity row after gravity and volume
  entries (existing behavior), so those appear in the database beside each
  reading.

| Check | iOS | Android | Web |
| --- | --- | --- | --- |
| Brew detail shows the current stage's warnings ("Warnings · 4": OG, FG, yeast, nutrients) | Pass | — | — |
| Unlinked brew shows only FG and yeast (no recipe item warnings), same as the web | Pass | Pass | Pass |
| Change stage: Secondary lists OG, volume and yeast with actions; FG stays hidden until OG is logged | Pass | Pass | Pass (review dialog) |
| Bulk aging, Packaged and Complete say "Some items are not complete yet." instead of repeating the list | Pass | Pass | — |
| Log OG / Log FG open Add entry with the role selected; after saving, the item is checked | Pass | Pass (FG) | — |
| Log yeast opens planned additions; logging the recipe yeast (iOS) or a manual yeast (Android, unlinked brew) checks it | Pass | Pass | — |
| Record volume opens the volume form; all met unlocks Secondary and later stages | Pass | Pass | — |
| Offline (airplane mode): a queued volume and a queued yeast check their items and unlock the move while the server has neither; both synchronize once on reconnect | — | Pass | — |
| Move to Secondary confirmation lists primary's open warnings (nutrients, FG far from estimate) and still allows the move; no warnings, plain confirmation | Pass (cancelled) | Pass (cancelled) | Pass (same two warnings, all four checks met) |
| Secondary brew with nothing open shows no warnings card; Complete from Secondary asks for packaging with a Record bottling action, packaged volume met | — | Pass | Pass |
| Moving back (Secondary → Primary) is always allowed and synchronizes | — | Pass | — |
| Dark mode: checklist marks, hints and action buttons readable | Pass | — | — |
| 200% font: checklist, hints and buttons wrap without clipping | — | Pass | — |
| Screen reader labels: each item reads "<item>, Done" or "<item>, Missing"; action buttons have their own label | — | Pass (TalkBack labels) | — |

### Web regression checks

- **Old vs new rules, every local brew.** The web's previous stage rules
  (`stageConfig.ts` at `ddb0fe1c`, copied as is) were run against the new
  shared rules on all 11 local brews (672 entries), each in all eight stages,
  linked and unlinked, with and without a current volume, and cut to many
  partial entry histories: 1,792 contexts and 10,752 stage-move decisions,
  plus every prerequisite's met state. No differences. Every warning and
  prerequisite was active in at least one context.
- **Web tracker in every stage.** Planned ("Planning Test Brew"), Primary
  ("Active Test Brew", "Unlinked Test Brew", the Mead Wiki brew), Secondary
  ("Long timeline test brew"), Packaged ("Inventory bottling example") and
  Complete ("Completed Key Lime Pie Test Brew"): every stage tab renders its
  panel, warnings and "Before you proceed" lists; no console or server errors.
- **A real move on the web.** The Mead Wiki brew moved Primary → Secondary
  through the Move to Secondary dialog (all four checks met, two warnings).
  It was moved back to Primary from Android afterward.
- Web tests (264) and typecheck pass.

Behavior change on Mobile: leaving primary now needs FG, current volume and
yeast as well as OG, matching the web (Mobile only checked OG before).

### Secondary follow-up reading ignores hidden rows

The "take a gravity reading and record current volume" warning (Secondary)
counted any GRAVITY row after the latest secondary addition, including the
hidden ABV-estimate row the server adds after secondary additions and volume
entries. Recording only a volume therefore cleared it, on the web and on
Mobile. The shared check now skips hidden rows and the server's calculation
rows (`abv_estimate`, `nutrient_basis`), the same ones the timeline hides.
This intentionally changes the web too.

- **Old vs new rules, every local brew.** Rerunning the comparison above:
  4 of 1,792 contexts differ, all "Completed Key Lime Pie Test Brew" in
  Secondary with its full history, all the follow-up warning turning on. Its
  only gravity rows after the secondary addition are hidden ABV estimates.
  No stage-move decision changed.
- **Web and Android.** "Completed Key Lime Pie Test Brew" was moved Complete
  → Secondary on the web. Both the web ("Warnings · 4") and Android showed the
  follow-up warning beside the three recipe item warnings. A 1.004 gravity
  reading logged on Android cleared it on both ("Warnings · 3"); the web then
  moved the brew back to Complete. No console or server errors.
- Records added: on that brew, a 1.004 gravity reading (Nov 24) and stage
  changes Complete → Secondary → Complete. While in Secondary the brew kept
  its Nov 10 end date, so the Mobile list showed it under All, not Active
  (existing server behavior for moving a completed brew back).
- brew-domain tests (68), Mobile tests (113), web tests (264) and the
  brew-domain, Mobile and web typechecks pass.

## #588 Yeast pitching and OG logging

Mobile logs yeast and OG the way the web's Log yeast and Log OG dialogs do.
The save logic is shared (`@meadtools/brew-domain` `original-gravity.ts` and
`yeast.ts`) and both web dialogs now use it. Before this, Mobile saved an OG
without the hidden `nutrient_basis` row the web saves with it, so the web
said "Log OG first" before nutrient additions on a brew whose OG was logged
on Mobile.

Records added during the checks, kept for inspection:

- "Pitch and OG test 588" (new, from Key Lime Pie, Android): Planned →
  Primary, OG 1.060 with estimated FG 1.000 (and its basis), Lalvin ICV D47
  2 packets × 5 g (offline), FG 1.002 (offline).
- "Web dialogs test 588" (new, from Key Lime Pie, web): Planned → Primary,
  the same OG and yeast through the web dialogs.
- "Unlinked Test Brew" (Android): OG 1.101 entered as 24 °Bx with estimated
  FG 1.000 (and its basis), queued offline and synchronized.
- "Active Test Brew" (iOS): manual yeast Lalvin 71B 5 g; OG 1.092 with
  estimated FG 1.008 (and its basis).

| Check | iOS | Android | Web |
| --- | --- | --- | --- |
| Log OG from the checklist opens OG with the suggested OG and the recipe's estimated FG filled in; choosing OG on Add entry does the same | — | Pass | Pass (dialog: 1.056, 0.996) |
| A brew with no recipe starts empty; saving empty shows "Enter a value." on both fields | Pass | Pass | — |
| Fermentable SG shown and updated; an OG away from the suggestion shows the web's warning; an FG above the OG blocks saving | Pass (fermentable SG) | Pass | Pass |
| An OG in °Bx is converted (24 °Bx → 1.101) | — | Pass | — |
| Saving an OG creates the OG reading and its hidden nutrient basis; the timeline shows one row | Pass | Pass (online and offline) | Pass |
| Log yeast from the checklist opens the recipe's yeast (Lalvin ICV D47, 10.02 g, Low) | — | Pass | Pass (same defaults) |
| Switching to packets clears the amount and shows the packet hints; 2 × 5 g shows "Yeast weight used for guidance: 10 g" | — | Pass | Pass |
| Manual yeast: brand chips, strain search with catalog suggestions, picking one sets its catalog nitrogen requirement | Pass (71B, Low) | — | — |
| A yeast or OG queued offline checks its checklist item and synchronizes once on reconnect | — | Pass | — |
| Discard on a queued OG also discards its hidden basis; nothing is sent afterward | — | Pass | — |

### Same entries as the web

The OG, nutrient basis and yeast entries saved by Mobile on "Pitch and OG
test 588" and by the web dialogs on "Web dialogs test 588" (same recipe, same
choices) were compared field by field through the API: identical, apart from
IDs and times. The brew logged on Mobile shows in the web tracker with OG
1.060, yeast Lalvin ICV D47, and no "Log OG first" block (the next step is
Log Go-Ferm, prefilled with 12.5 g from the 10 g pitch).

### Other changes

- A queued hidden row (such as the basis) no longer shows as an empty
  timeline row.
- An OG and its basis are stored together before either is sent
  (`enqueueAll`), so neither is saved alone and the save is one step.
- brew-domain tests (76), Mobile tests (118), web tests (264), i18n (3); the
  brew-domain, Mobile and web typechecks; Mobile lint; iOS and Android
  exports all pass.

## #589 Planned and Primary stage panels

Brew detail on Mobile shows the web's Planned and Primary stage panels. What
they show comes from a new shared module, `@meadtools/brew-domain`
`stage-panels.ts` (grab list and prep summary; Primary focus, planned items
with their logged state, Go-Ferm and nutrient rules), which the web panels
now use as well. `StagePanelShared` re-exports the shared line helpers so the
web keeps one copy.

### Web regression check

The web panels' previous calculations (`PrimaryStagePanel`,
`PlannedStagePanel` and `StagePanelShared` at `4eb6bb42`, copied as is) were
run against the shared module on all 13 local brews (701 entries) plus
synthetic variants for paths no local brew reaches (logged Go-Ferm used and
not used, nutrient additions with and without logged components, a logged
recipe note, a recipe that plans primary losses), each linked and unlinked,
with and without a current volume, and cut to many partial histories: 1,980
contexts, no differences. Every focus (pitch, nutrients, FG, transfer,
ready) and nutrient block (needs OG, yeast, Go-Ferm) occurred. The refactored
web Planned ("Planning Test Brew") and Primary ("Pitch and OG test 588",
"Web dialogs test 588") panels render the same items with no console errors.

Records added during the checks, kept for inspection:

- "Panels test 589" (new, from Key Lime Pie, Android): Planned → Primary from
  the panel; offline: both primary ingredients (Log missing ingredients),
  Go-Ferm marked not used, the recipe primary note; online: OG 1.056 with
  estimated FG 0.996 (and its basis), Lalvin ICV D47 10.02 g, nutrient
  addition 1 (Fermaid O 6.16 g).

| Check | iOS | Android | Web |
| --- | --- | --- | --- |
| Planned: Start primary, grab list with alternate amounts, yeast and Go-Ferm water, nutrient totals, stabilizers, additives and secondary ingredients match the web | — | Pass | Pass |
| Start primary fermentation asks to confirm and moves the brew to Primary | — | Pass | — |
| Primary: status tiles, focus and its actions, OG and FG notices, and the yeast, ingredient, additive, nutrient and note sections with counts | Pass (unlinked brew) | Pass | Pass (same items) |
| Offline: Log missing ingredients, Mark Go-Ferm not used and Add note queue entries shown as "Waiting to sync"; each synchronizes once on reconnect | — | Pass | Pass (shown as logged) |
| Nutrients say "Log OG first." until OG is logged; after OG and yeast the focus moves to nutrients and Log next nutrient opens addition 1 recalculated from the logged OG | — | Pass | Pass (same 6.16 g) |
| Log OG, Log yeast and the row Log buttons open the matching entry form directly | — | Pass | — |
| For "Panels test 589" the Mobile and web panels list the same items, counts and logged states | — | Pass | Pass |

### Other changes

- The outbox refused the web's "Go-Ferm not used" entry because its amount
  is 0, so Mobile could not save that decision (online or offline). A zero
  amount is now accepted only for that decision (`goFermUsed: false`).
- A queued recipe note shows "Waiting to sync" until the server has it.
- brew-domain tests (79), Mobile tests (123), web tests (264), i18n (3); the
  brew-domain, Mobile and web typechecks; Mobile lint; iOS and Android
  exports all pass.

## #590 Secondary, Bulk age, Packaged and Complete stage panels

Rebased onto `preview` at `b96493a3` first (account, inventory, recipes and
hydrometer areas). Both dev clients were rebuilt for the new native modules
(`react-native-svg`, `expo-print`, `expo-sharing`,
`react-native-pdf-renderer`). The iOS build needed React Native from source
(`RCT_USE_PREBUILT_RNCORE=0`): the prebuilt core lacks
`RCTPackagerConnection`, which `expo-dev-launcher` 57.0.23 links against.

Brew detail on Mobile now shows the web's Secondary, Bulk age, Packaged and
Complete panels. What they show comes from `@meadtools/brew-domain`
`stage-panels.ts` (`secondaryStageState`, `bulkAgeStageState`,
`packagedStageState`, `completeStageState`), and the web panels use it too.
The supplemental stabilizer calculation and the entries Log supplemental
stabilizers saves moved there from the web panel unchanged.

### Web regression check

The web panels' previous calculations (the four panels at `d225aaf8`,
copied as is) were run against the shared functions on all 16 local brews
(712 entries) plus synthetic variants for paths no local brew reaches
(logged stabilizers diluted by later secondary additions, Campden-tablet
sulfite, a recipe that plans secondary losses, packaging with bottle rows,
tastings and a completion), each with and without a current volume and cut
to many partial histories: 1,140 contexts across the four panels, no
differences. Supplemental stabilizers (233 contexts, 35 with Campden
tablets), the volume reminder after stabilizers, planned bottling volume,
outstanding items, packaging, tastings and completion all occurred. The
refactored web Secondary, Packaged and Complete panels render with no
console errors.

Records added during the checks, kept for inspection:

- "Panels test 589" (Android): FG 1.000, volume 4.5 gal, Primary →
  Secondary, potassium sorbate 5.99 g, the four secondary ingredients
  (scaled to 4.5 gal), the five recipe additives, the first recipe secondary
  note, Secondary → Bulk aging, a tasting, Bulk aging → Packaged, bottling
  of 20 × 375 mL, Packaged → Complete.

| Check | iOS | Android | Web |
| --- | --- | --- | --- |
| Secondary: tiles, focus and actions, ingredients, additives and notes with counts | Pass (unlinked brew) | Pass | Pass (same items) |
| Scale secondary ingredients rescales the rows to the current volume (Key Lime Juice 0.25 → 0.2 gal, Honey 1 → 0.81 lb) and Log missing additions saves the scaled amounts | — | Pass | Pass (same amounts) |
| Log stabilizers opens planned additions; once one is logged it leaves the actions and "Record the updated volume" appears with the estimated volume (4.93 gal) | — | Pass | Pass (same 4.93 gal) |
| Log missing additives and Add note queue entries and update the counts and warnings | — | Pass | Pass |
| Bulk age: tiles, focus actions, outstanding recipe items | — | Pass | — |
| Packaged: before packaging shows the batch volume and "Needs packaging"; after Record bottling shows Ready and the packaging recap | — | Pass | Pass |
| Complete: completed date, ABV 6.69%, packaged volume 1.98 gal, 20 packages, OG, FG, latest gravity, packaging recap, recent tasting | Pass | Pass | Pass (same values) |

### Other changes

- Recipe items logged from the Bulk age panel carry the `BULK_AGE` stage,
  as on the web.
- brew-domain tests (95), Mobile tests (156), web tests (266), i18n (3); the
  brew-domain, Mobile and web typechecks; Mobile lint; iOS and Android
  exports all pass. Web lint on the stage panels reports the same error as
  before this change (`Date.now()` during render in `PackagedStagePanel`).

## #591 Gravity and temperature charts

Brew detail on Mobile shows the web's "Manual timeline readings" chart. The
points come from a new shared module, `@meadtools/brew-domain`
`brew-charts.ts` (`buildManualBrewChartData`, moved from the web's
`BrewTimelineCharts` unchanged, plus `manualTemperatureUnit` and
`brewChartSamples`); the web chart uses it too. Mobile draws it with the
`TimeSeriesChart` that `preview` added for hydrometer readings (#613), so the
brew and hydrometer charts look and read alike. Wireless hydrometer readings
stay in the hydrometer area.

- Series: gravity (in the brew's gravity unit), temperature (in the first
  reading's unit, as on the web), the server's ABV estimates, pH and volume
  (in the recipe's volume unit). Only series with readings are offered;
  gravity and temperature start visible. OG and FG are marked from the
  logged readings. Readings queued on this device are charted; rejected
  ones are not.

### Web regression check

The web's previous point builder and temperature unit (`BrewTimelineCharts`
at `1b9dc068`, copied as is) were run against the shared functions on all 16
local brews cut to partial histories: 66 contexts, 805 points (711 gravity,
49 ABV estimates, 15 temperature, 12 pH, 18 volume), no differences. The web
Charts tab renders the same series for "Panels test 589" (gravity, ABV,
volume) with no console errors.

| Check | iOS | Android | Web |
| --- | --- | --- | --- |
| "Panels test 589": gravity 1.056 → 1.000, 7 ABV estimates (latest 6.69%), volume 4.5 gal; OG and FG marked | Pass | Pass | Pass (same series) |
| Screen reader summary per series (count, minimum, maximum, latest) and the selected reading | — | Pass | — |
| Dark mode at 200% font: legend wraps, axis labels stay on one line, dates stack | — | Pass | — |

iOS was checked after Xcode's first-launch setup was finished (it had
blocked the simulator tools after the #590 checks).

- brew-domain tests (97), Mobile tests (158), web tests (266), i18n (3); the
  brew-domain, Mobile and web typechecks; Mobile lint; iOS and Android
  exports all pass.

## #592 Brew photos and cover images

The brew screen gets a Photos section (after the charts) and shows the
cover after the brew's header and actions, where the web owner page puts
it. It uses the web's photo and cover endpoints through six new
`@meadtools/api-client` methods (list, upload, delete, signed access, get
cover, set cover). Photos come from the camera or the system photo picker
(`expo-image-picker`), are resized on the device to the web's 1,600 px
edge and encoded as JPEG at decreasing quality until they fit the 3 MB
upload limit (`expo-image-manipulator`), and the server re-encodes them to
WebP as for web uploads. Only the camera asks for permission; the photo
picker needs no library access. Limits, error messages and the Premium rule
come from the web (`BREW_IMAGE_LIMITS`, `brewImages.errors.*`): uploads
need Premium and connected storage, choosing a cover needs Premium, and
removing photos or the cover stays allowed after Premium ends. Mobile shows
no prices or purchase links. A failed upload keeps its body and operation
ID, so Retry upload cannot create a duplicate. The section needs a
connection; pulling to refresh also reloads photos and the cover, so a
Premium change shows without leaving the brew.

The `expo-image-picker` config plugin adds the iOS camera and photo
library usage texts, so the native projects must be regenerated
(`expo prebuild`) before building a development client. A client built
without them closes on iOS when the picker asks for access. Both clients
were rebuilt (iOS with `RCT_USE_PREBUILT_RNCORE=0`); Android gets its
camera permission from the module's own manifest.

| Check | iOS | Android | Web API |
| --- | --- | --- | --- |
| Free account: "Premium is required to upload photos or choose a cover.", no upload controls, prices or links | — | Pass | — |
| Premium account: Take photo, Choose photo, "Use the new photo as the cover", limits and usage | Pass | Pass | — |
| Choose photo opens the system picker with no permission prompt | Pass | Pass | — |
| Take photo: camera permission prompt, camera, photo uploaded (1200 × 1600) without changing the cover | — | Pass | — |
| Library photo with the cover switch on: uploaded, marked "Current cover", banner after the header and actions | Pass (1600 × 1200) | Pass (400 × 241) | Pass (listed, cover, both signed sizes load) |
| 4000 × 2410 photo: stored at 1600 × 964 | — | Pass | Pass |
| Use as cover moves the cover; Remove cover clears it and the banner | — | Pass | Pass |
| Upload after Premium ended (screen still open): the web's Premium message and Retry upload, as on the web | — | Pass | — |
| Pull to refresh after Premium starts or ends: the section switches between upload controls and the Premium notice | — | Pass | — |
| After Premium ended: a photo offers only Remove photo; the confirm alert removes it; "No photos yet." | — | Pass | Pass (marked for cleanup) |

The web pane stayed signed in to another account, so the web side was
checked through the same API calls the web Photos tab makes. Removed test
photos wait for the next image cleanup run to delete their stored files
(the local server has no cron secret).

- Mobile tests (163), web tests (266), api-client tests (41), api-contract
  tests (77), brew-domain tests (97), i18n (3); the api-client, Mobile and
  web typechecks; Mobile lint; iOS and Android exports all pass.

## #593 Brew QR codes

Brew detail gets a QR code button and the Brews list a Scan QR code
button. The code is built on the device by the web's own generator
(`@meadtools/brew-domain/qr`): the same URL, SVG and checks (the brew must
be in this account, and Premium is checked again before every share). Its
base URL is the server the app uses, without the Android emulator's
localhost rewrite, so it matches the web's for the same server. Share image
sends a PNG of the code; Share SVG for printing sends the web's SVG file.

The scanner (`expo-camera`) reads web brew links (printed `/brews/<id>`
codes and brew pages, with or without a locale) and `meadtools://` links
through a new shared parser, `parseBrewLink` in
`@meadtools/brew-domain/links`. Web links count on meadtools.com and on the
server the app uses. Brews in this account open in the app; others get a
message with Open on the website; other codes are named as not MeadTools
brew links. A phone's own camera keeps opening printed codes on the website
until Universal Links and App Links land (#549). Free and expired accounts
see the web's Premium messages, without prices or upgrade links.

`expo-camera` is a new native module: regenerate the native projects
(`expo prebuild`) and rebuild development clients. Both camera plugins share
one camera text and keep the microphone blocked (tested). On Android, the
regenerated project needs `ANDROID_HOME` (prebuild removes
`local.properties`).

| Check | iOS | Android | Web |
| --- | --- | --- | --- |
| Free account: QR code shows the web's Premium message, the scanner its own; no prices or links | Pass | — | — |
| Premium: QR code for "Expired account bottling brew" with its URL | Pass | — | Same SVG from the web's QR action (byte for byte) |
| The code on screen decodes to the same URL as the web's | Pass | — | Pass |
| Share image: 1536 × 1536 PNG, white border, decodes at 1536 and 354 px | Pass | — | — |
| Share SVG for printing: the web's 16 KB SVG | Pass | — | — |
| Camera permission prompt, then the scanner | — | Pass | — |
| Scanning the web-generated code opens the brew in the app | — | Pass | — |
| Another account's brew: "This brew isn't in your account…", Open on the website opens the scanned link | — | Pass | — |
| A non-MeadTools code: "This code isn't a MeadTools brew link." | — | Pass | — |

The first Share image shared a large white PNG with the code small in a
corner (`toDataURL` with a size enlarges the canvas without scaling the
drawing). It now draws from a fixed-size copy of the code off screen.

Android scans used the emulator's virtual scene camera with the generated
codes as its wall poster (`-virtualscene-poster`, the `Walk_to_image_room`
macro); the iOS Simulator has no camera.

Not checked: scanning on iOS (no simulator camera), sharing on Android.

## #594 Brew containers

Brew detail gets the web's Current containers section (BrewVessels) after
the brew's summaries, and Change stage gets the web's container field
(BrewContainerFields) for Premium accounts. The container rules moved from
the web hook into `@meadtools/inventory-domain` (`brew-containers.ts`):
vessel groups, the units this brew may use, adding a type (a free
unlabeled unit first), removing a type, setting the unlabeled count
(chosen units first), ticking labeled units, the summary and the
`containers` change with the brew's starting units as `expected_ids`. The
web hook uses them; its behavior is unchanged (old and new compared on
3,000 random equipment sets and selections: 89,001 checks, no
differences).

- Within a stage, Save containers sends the change with the current stage
  (`PATCH /api/brews/{id}` with `stage` and `containers`), as on the web.
- On Change stage, the change goes with the move (`stage`,
  `stage_change_datetime` and `containers` in one request, as the web's
  stage dialogs send it). The server takes containers only with an online
  stage change, so the field shows only online and with no queued stage
  change; without a container change the move is queued as before.
  Completing releases every container, so no change goes with Complete.
- Each draft keeps one operation ID, so a retried save is never applied
  twice. Failures show the web's equipment messages.
- After a save, the brew, its history and equipment availability reload;
  pulling to refresh also reloads them, so a Premium change shows.
- Free and expired accounts see that containers need Premium, with no
  prices or links, and Change stage keeps the Inventory note.

The existing `updateBrew`, `getEquipment` and `getBrewInventory` client
calls already used the contract's schemas; a new api-client test covers a
container change sent with its stage and the error code kept on the error.

| Check | iOS | Web API |
| --- | --- | --- |
| "Containers test 594" (Planned): "No containers assigned"; the editor lists Test carboy 594 · 5 L · 3 available · 3 total | Pass | — |
| Add the type, unlabeled count 2 (+ disabled at the maximum), tick "Blue", Save containers: "Test carboy 594 × 3", "0 available · 3 total", stage stays Planned | Pass | Pass (all 3 units on the brew; history: assigned × 2, assigned Blue × 1) |
| Change stage shows the field with the stage hint; count 1, untick Blue, Move to Primary | Pass | Pass (stage Primary, one stage-change entry, 1 unit kept, 2 released) |
| Container history: assigned and released rows with times; Manage equipment link | Pass | — |
| Premium ended, pull to refresh: the Premium notice only; Change stage shows the Inventory note | Pass | — |

The test brew and three test carboys were made for this check and removed
afterward (carboys released and archived, brew deleted); the account's
Premium date was restored.

Not checked: Android (the shared rules are covered by tests and the web
comparison; the screens use no platform-specific code).
