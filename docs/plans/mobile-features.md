# MeadTools Mobile feature plan

> Active plan for reaching web parity before the first store release. Areas that have shipped are described in the [mobile guide](../guides/mobile.md). Move this to `docs/archive/plans/` once release readiness is done.

## Product role

MeadTools Mobile brings almost everything a brewer does on the web to iOS and
Android: building and browsing recipes, running brews from start to finish,
calculators, hydrometers, inventory and AI chat. Brew-day work keeps its
offline-first behavior, and brews can set reminders that notify on the phone,
which the web can't do. A short list of administrative and integration pages
stays on the web (see below).

## Release decision (November 15, 2026)

- **The first store release waits for parity** with the web feature set below,
  instead of shipping a smaller companion in January 2027.
- Monthly web releases use `Mobile production build: skip` until the parity areas
  and release readiness are complete, except for builds that only go to testers.
  The January 4, 2027 release is the first of those: it says `run`, and its
  builds go to TestFlight and Play internal testing. #439 covers the first
  public release.
- **Premium is not purchasable on Mobile.** Accounts that bought Premium (or
  chat credits) on the web get the matching features on Mobile. Mobile has no
  purchase flow, prices, or calls to action to buy; Premium-only screens explain
  that the feature is part of Premium without linking to a checkout. Confirm the
  current App Store and Google Play rules for free companions to a paid web
  service before submission.

## Stays on the web

- Admin tools
- Desktop app download and taplist embed pages
- MCP and chatbot-marketplace integration setup
- Release emails and subscriber management
- Inventory spreadsheet import and export
- Premium and credit purchases, billing and Ko-fi/Stripe management

Legal pages, the contact form, release notes and the recipe builder tutorial are
reached through links to the web.

## Done

- Expo SDK 57, React Native 0.86, Expo Router, npm workspace integration
- EAS development, preview and production profiles; production builds only by
  approved dispatch
- Shared domain, schema, contract and API packages; environment-aware API client
- Password and Google sign-in, protected routes, SecureStore session restore
- Active brew list, brew overview, recent activity timeline
- Durable, account-scoped outbox: gravity (OG/FG, refractometer correction),
  temperature, pH, volume, additions, notes, tastings, issues and stage changes
  are saved on the device and synchronized exactly once (#444, #445, #522, #520)
- Online-only actions: entry edits and deletes, stock deduction for additions,
  stock-review notice when tracking is unavailable (#521)
- Planned recipe additions from the recipe snapshot (#532)
- Bottling with packaging stock and finished-mead output; untracked for free and
  expired accounts (#531)
- Device verification on iOS and Android, web parity, English and German (#446)
- Navigation shell: native tabs for Brews, Recipes, Tools, Inventory and
  Account, with placeholders until each area lands (#562); AI chat later took
  Account's tab, and Account opens from a header button (#690)
- Parity areas 2–12 (#550–#560): platform, calculators, brews and the brew
  tracker, recipes and the recipe builder, hydrometers, inventory and equipment,
  community, AI chat and account
- Tablet layouts: lists beside the open item on iPad and Android tablets (#633)
- Native builds declare English and German, so the system language settings
  offer them (#582)
- Brew reminders as local notifications: custom reminders on a brew (#700) and
  nutrient addition reminders from the recipe's schedule, offered when a brew
  moves to Primary (#701). A 1/3 sugar break reminder needs server push and
  waits for the hydrometer work after the first release.
- Accounts and sign-in (#694): sign-in screen links and a clear Google
  no-account message (#658), account creation in the app (#668), Sign in with
  Apple on iOS (#659) and account deletion that starts in the app (#669)
- Over-the-air updates on `preview` and `production` channels, limited to
  builds with the same native fingerprint; `preview` pushes publish an update
  instead of a build when native code is unchanged (#664)
- MeadTools app icon (light, dark and tinted on iOS; adaptive and themed on
  Android), notification icon and light and dark splash from the website's
  logo (#657)
- Crash and error reporting with Sentry, without personal data (#660)
- Universal Links and App Links: MeadTools website links and brew QR codes
  scanned with the camera open the matching screen (#663)
- Use without an account: calculators, public recipes and the recipe builder;
  sign-in opens when something needs an account (#705)

## Parity areas

Each area becomes a parent issue with one child issue per slice, delivered as one
PR per parent with one commit per child (one Expo build per parent). Each area
also adds the typed `@meadtools/api-client` methods (and any missing
`@meadtools/api-contract` schemas) for its own routes; 14 of about 112 web API
routes are covered today. Suggested start: area 2's navigation shell, then
area 3 (calculators), with area 1's people-dependent work (artwork, store
accounts, tester distribution) in parallel.

### 1. Release readiness (#549)

Split on December 19, 2026 into three parents, each one PR with one commit per
child, so each part lands on its own release. A fourth, 1D, adds a feature the
web can't offer:

- **1A: Accounts and sign-in (#694):** sign-in screen links and a clear Google
  no-account message (#658), account creation in the app (#668), Sign in with
  Apple on iOS (#659) and account deletion that starts in the app (#669). It
  merged to `preview` on December 19, so the server and web changes ship in
  the January 4, 2027 release.
- **1B: Builds, tester distribution and app services (#695):** branding (#657),
  crash and error reporting (#660), over-the-air updates per channel (#664),
  Universal Links and App Links for `https://meadtools.com` (#663), production
  build configuration (#661), TestFlight and Play internal testing (#662) and
  using the app without an account (#705).
  Aiming for the January 4, 2027 release, so the website's app-link files are
  live before links are checked on tester builds. The first tester builds were
  made locally in December; the production workflow makes the first EAS ones
  after that release, for testers only.
- **1C: Device testing and store submission (#696):** Google Play's closed test
  (#667; it applies to the account), real-device checks of every area (#665)
  and the store listings (#666), landing with the March 1 release and the first
  production build (#439).
- **1D: Brew reminders (#699):** custom reminders on a brew (#700) and nutrient
  addition reminders from the recipe's schedule (#701).

### 2. Platform (#550)

- Navigation shell: top-level sections (for example tabs for Brews, Recipes,
  Tools, Inventory and Account) so each parity area has a home. Start here.
- Mobile linting and the two existing lint errors
- Accessibility pass (screen readers, dynamic type), long-list performance

### 3. Calculators (#551)

Mostly shared math in `@meadtools/core`; available offline.

- Nutrient calculator
- Stabilizers (sulfite, sorbate)
- Juice and fruit sugar, yeast table
- Extra calculators: ABV, Brix, refractometer correction, temperature
  correction, estimated OG, blending, bench trials, priming sugar, bottling
- ABV without OG (Woodland Brew)

### 4. Brews: list and lifecycle (#552)

- Completed and archived brews alongside active ones, with search and filters
- Start a brew from a recipe; brew settings (name, batch, start date, email
  alerts, visibility)
- Update the recipe snapshot; delete a brew

### 5. Brew tracker parity (#553)

- Stage panels with checklists and warnings, matching the web tracker
- Yeast pitching (packets or weight, Go-Ferm) and OG logging dialogs
- Gravity and temperature charts
- Brew photos and cover images (Premium)
- Brew QR codes: scan to open a brew, show and share a brew's code (Premium)
- Containers and vessels (Premium)

### 6. Recipes: browse and view (#554)

- Your recipes list and recipe detail (ingredients, targets, nutrients,
  stabilizers, additives, notes)
- Recipe costs (Premium), covers, print or share

### 7. Recipe builder (#555)

- Create and edit recipes: ingredients, volumes, gravity targets, yeast,
  nutrients, stabilizers, additives, notes
- Open AI recipe drafts handed off from chat or MCP
- Move recipe state out of the web's `RecipeProvider` into a shared package so
  web and Mobile use one implementation

### 8. Hydrometers (#556)

- Linked devices (iSpindel, RAPT) and their brews
- Readings and logs, including a brew's live readings
- Device setup and tokens where practical on a phone; otherwise linked to the web

### 9. Inventory and equipment (Premium) (#557)

- Stock overview, add, edit, adjust and archive
- Finished meads and storage organization
- Equipment
- Costs and currency

### 10. Community (#558)

- Public recipes and brews: browse, search, view
- Comments and ratings
- Make a recipe or brew public

### 11. AI chat (Premium) (#559)

- Chat with conversations and drafts
- Send a photo with a message, and check the numbers read from it (#709)
- Review and save brew entries the assistant drafts (#709)
- Credit balance and usage (no purchases)

### 12. Account (#560)

- Profile, username and avatar settings
- Premium and credit status (read-only)
- Product-update email preferences
- Account deletion request

## Localization direction

Git is the translation source of truth. `@meadtools/i18n` shares translation
resources and metadata while web and mobile keep platform-specific runtime
adapters. App-neutral keys should be reused when their meaning matches;
feature work changes English locale JSON, and Weblate generates German
suggestions after the change reaches `preview`. Mobile segment and toggle labels
need short translations. See `docs/maintainer/translation-workflow.md` for review and
deployment behavior.
