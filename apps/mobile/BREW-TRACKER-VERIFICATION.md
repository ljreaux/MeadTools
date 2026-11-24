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
