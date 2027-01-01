# MeadTools Mobile

The Expo and React Native app includes recipes, brew tracking, tools,
hydrometers, inventory and chat. New brew entries can queue offline, and
brews can set reminders that notify on the phone.
See [Mobile and offline use](../../docs/guides/mobile.md) for workflows
and [MeadTools Docs](../../docs/README.md) for engineering guidance.
Build availability and store release status are separate.

## Local development

Install workspace dependencies from the repository root:

```sh
npm ci --legacy-peer-deps
```

Start the Expo development server:

```sh
npm run dev:mobile
```

This uses the app's default API unless you have a local override. Use the EAS
preview environment command below when checking behavior against preview data.

For repeated iOS Simulator checks, install a development client once using
the `development-simulator` EAS profile. It uses the preview environment and
does not require a new build for JavaScript, styles, or translation changes:

```sh
cd apps/mobile
EAS_BUILD_PROFILE=development-simulator eas build --platform ios --profile development-simulator
EAS_BUILD_PROFILE=development-simulator eas env:exec preview 'eas build:run --platform ios --profile development-simulator --latest'
EAS_BUILD_PROFILE=development-simulator eas env:exec preview 'EXPO_NO_DOTENV=1 npx expo start --dev-client'
```

The first command is needed only when no compatible development build exists.
After switching branches, run the final command and press `i` in Expo CLI to
open the project through Metro. Opening the installed app from the Simulator
home screen can load its older embedded bundle. Rebuild the development client
when native dependencies or native app configuration change. A local
`expo run:ios` build requires Xcode 26.4 or newer for Expo SDK 57.

To install the existing Android preview APK on an emulator without a new build:

```sh
cd apps/mobile
EAS_BUILD_PROFILE=preview eas env:exec preview 'eas build:run --platform android --profile preview --latest'
```

If Android reports `INSTALL_FAILED_UPDATE_INCOMPATIBLE`, the emulator has the
same package signed with a different key. Use a fresh emulator to preserve the
existing app's local data.

The app uses `https://meadtools.com` by default. To point a local or preview
build at another API, copy `apps/mobile/.env.example` to
`apps/mobile/.env.local` and set `EXPO_PUBLIC_MEADTOOLS_API_URL` to an absolute
HTTP or HTTPS URL. EAS environments can provide the same variable without a
committed environment file.

Google sign-in additionally uses platform OAuth client IDs:

- `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`
- `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`
- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` for an Expo web build

The API must receive the corresponding server-side `GOOGLE_IOS_CLIENT_ID` and
`GOOGLE_ANDROID_CLIENT_ID` values so it can verify native Google ID-token
audiences. Client IDs are public identifiers; Google client secrets remain
server-only and must never use an `EXPO_PUBLIC_` variable.

EAS preview builds can run with password sign-in when the Google client IDs are
not configured. The preview build uses an inert iOS URL scheme so the native
plugin can load, and the Google button stays hidden. To enable Google sign-in
in preview builds, set all three `EXPO_PUBLIC_GOOGLE_*_CLIENT_ID` variables in
the EAS `preview` environment. Production builds still require a valid iOS
client ID during app configuration.

Open a platform directly:

```sh
npm run mobile:ios
npm run mobile:android
```

Run the mobile TypeScript check:

```sh
npm run mobile:typecheck
```

Before a native build, check that installed Expo SDK packages match the app's
SDK version from `apps/mobile`:

```sh
EXPO_NO_DOTENV=1 EAS_BUILD_PROFILE=preview npx expo install --check
```

Expo CLI commands that affect EAS configuration or credentials should be run
from `apps/mobile`, where `app.json`, `eas.json`, and `.eas/workflows` live.

## EAS builds

The EAS project must be connected to the `ljreaux/MeadTools` repository in its
GitHub settings before branch pushes can start workflows automatically.

- The [preview workflow](.eas/workflows/create-preview-builds.yml) watches the mobile app, shared packages, root npm manifests and shared TypeScript configuration. The [build gate](../../scripts/eas-preview-build-gate.mjs) checks mobile impact and translation deferral first; a web-only push skips Mobile entirely. After the quality checks, a fingerprint job looks for an Android internal and an iOS Simulator preview build with the same native code. If one exists, the push is published to it as an over-the-air update on the `preview` channel; only a native change starts a new build. Updates don't count toward the monthly EAS build allowance.
- A release PR merged into `main` with the `build-mobile-production` label
  starts the [production workflow](.eas/workflows/create-production-builds.yml).
  Without the label, the [build gate](../../scripts/eas-production-build-gate.mjs)
  stops the run, so a web/API release can promote mobile source without
  releasing the mobile app. To retry an approved release, first check EAS for an
  existing run, then run the workflow against the exact merged `main` commit
  from `apps/mobile`:

  ```sh
  eas workflow:run .eas/workflows/create-production-builds.yml --ref <main-commit-sha>
  ```

  It builds when the native code changed and otherwise publishes an update on
  the `production` channel, so the same approval covers both. Record the EAS
  run URL and verify the builds or update before announcing Mobile. The
  [monthly gate](../../docs/maintainer/monthly-release-gate.md) checks that the
  PR’s Mobile build decision matches the label.

- Production iOS builds require Apple Developer Program membership and signing
  credentials; preview Simulator builds do not.

### Profiles and environments

| Profile                 | For                      | MeadTools server      | iOS result                       |
| ----------------------- | ------------------------ | --------------------- | -------------------------------- |
| `development-simulator` | Local work through Metro | `preview` environment | Simulator                        |
| `preview`               | Checking merged work     | preview.meadtools.com | Simulator                        |
| `production`            | Testers and the stores   | meadtools.com         | Real devices, through TestFlight |

Each EAS environment (`development`, `preview`, `production`) holds its own values:

| Variable                                                                                                       | Needed for                                                                              |
| -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_MEADTOOLS_API_URL`                                                                                | A server other than meadtools.com                                                       |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google sign-in; production iOS builds fail without the iOS one                          |
| `EXPO_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`                                  | [Crash reports](../../docs/developer/mobile-crash-reports.md) and readable stack traces |

EAS keeps the signing credentials: the Android upload key and Play service
account, and the iOS distribution certificate, provisioning profile and App
Store Connect API key. Manage them with `eas credentials`; none belong in this
repository. EAS also numbers the builds. The number is in brackets after the
version at the bottom of **Account**.

A local EAS build (`eas build --local`) doesn't use the monthly build
allowance. Add `EXPO_NO_DOTENV=1` when `.env.local` points at a local server,
or the build fails because its runtime fingerprint doesn't match:

```sh
EXPO_NO_DOTENV=1 eas build --local --platform android --profile production
```

A local Gradle build made in this checkout (such as `expo run:android`) edits
files in `node_modules`, which changes the Android fingerprint. If the EAS build
stops with "Runtime version mismatch", run `npm ci` at the repository root and
build again. Do the same before publishing an update from this checkout.

iOS needs a Mac with Xcode, CocoaPods and fastlane. The app config also needs
the Google iOS client ID before EAS loads it, so run the build inside
`eas env:exec`:

```sh
export EXPO_NO_DOTENV=1
EAS_BUILD_PROFILE=preview eas env:exec production \
  'EAS_BUILD_PROFILE=production eas build --local --platform ios --profile production'
```

If it stops with "Distribution certificate … hasn't been imported
successfully", the Mac is missing Apple's current intermediate certificate. Add
**Worldwide Developer Relations - G3** from
[Apple's certificate authority page](https://www.apple.com/certificateauthority/)
to the login keychain.

If `eas submit` or `eas credentials` can't read the app config, on either
platform, use the same `env:exec` wrapper.

## Tester builds

A new production build is sent to testers by the production workflow: Android
to Play **internal testing**, iOS to **TestFlight**. Neither reaches the public
stores from there. To send a build made another way:

```sh
eas submit --platform android --profile production --path <file.aab>
eas submit --platform ios --profile production --path <file.ipa>
```

`submit.production` in `eas.json` holds the Play track and the App Store Connect
app's Apple ID number (`ascAppId`). Changing `eas.json` changes the native
fingerprint, so the next release needs new builds instead of an update.

What to tell testers:

- **iPhone or iPad:** install Apple's TestFlight app, then accept the email
  invitation or open the TestFlight link.
- **Android:** open the internal-testing link with the Google account that is
  on the tester list, accept, then install from Google Play. Remove an older
  MeadTools preview build first, because it is signed differently.
- Tester builds use meadtools.com, so recipes and brews are real. Sign in with
  your own MeadTools account, or use the calculators, public recipes and recipe
  builder without one.
- To report a problem, say what you did, your phone and its system version, and
  the version line at the bottom of **Account**. Tap that line first: if
  the app has taken an over-the-air update, it adds the update's code. Nothing
  changes on a fresh install.

## Over-the-air updates

`expo-updates` lets preview and production builds take JavaScript, styles and
translations without reinstalling. Development builds always load JavaScript
from Metro and ignore it.

- **Which builds an update reaches.** `runtimeVersion` uses the `fingerprint`
  policy: a hash of native dependencies, config plugins and native app config.
  An update only reaches builds with the same hash, so JavaScript that needs a
  new native module can't land on a build without it. Each store-bound
  profile in `eas.json` has its own `channel` and `environment`; the
  fingerprint and update jobs must use the same environment as the build, or
  the hashes differ.
- **What the user sees.** Nothing interrupts them. At launch the app checks
  its channel and downloads a newer update in the background; it runs on the
  next launch. The version line at the bottom of **Account** shows the version
  and build number. When the app is running a downloaded update, tapping the
  line shows or hides `update <id>` (the last 8 characters of the update ID),
  so testers can say exactly what they ran.
- **Publishing by hand.** Preview updates can be published freely from
  `apps/mobile`:

  ```sh
  EAS_BUILD_PROFILE=preview EXPO_NO_DOTENV=1 eas update --channel preview --environment preview --message "<what changed>"
  ```

  Production updates go through the production workflow above.
  `eas update:rollback` and `eas channel:pause` stop a bad update.

- **Updating builds made with `--local`.** The production workflow only finds
  builds made on EAS. For a local build it would start new builds, so publish
  the update from `apps/mobile` instead, with the same approval as a workflow
  run:

  ```sh
  EAS_BUILD_PROFILE=preview EXPO_NO_DOTENV=1 eas env:exec production \
    'EAS_BUILD_PROFILE=production eas update --channel production --environment production --message "<what changed>"'
  ```

  Then upload the source maps, which the workflow otherwise does, so crash
  reports from the update stay readable:

  ```sh
  EAS_BUILD_PROFILE=preview EXPO_NO_DOTENV=1 eas env:exec production 'npx sentry-expo-upload-sourcemaps dist'
  ```

  The update only reaches builds whose fingerprint matches this checkout. Once
  EAS has made production builds, use the workflow again.

- **Testing an update locally.** EAS builds get their channel from `eas.json`;
  a local build needs a temporary `updates.requestHeaders` entry of
  `{"expo-channel-name": "preview"}` in `app.json`. Build a Release
  configuration with the same environment as the update, for example
  `EAS_BUILD_PROFILE=preview EXPO_NO_DOTENV=1 eas env:exec preview 'npx expo run:ios --configuration Release'`.
  If the generated `ios` or `android` folder predates `expo-updates`, run
  `npx expo prebuild` with the same environment first. Publish the test
  update after the build: an app never replaces its embedded code with an
  older update. The header is part of the fingerprint, so publish while it is
  in place, then remove it without committing.

## Crash reports

Preview and production builds send crash and error reports to Sentry when
`EXPO_PUBLIC_SENTRY_DSN` is set; local and development builds stay silent.
See [Mobile crash reports](../../docs/developer/mobile-crash-reports.md) for
what is sent, the EAS variables and how to send a test report.

## App icon and splash

The app icon, Android adaptive icon layers, notification icon and splash
images are generated from the website's logo
(`apps/web/public/icons/icon-512.png`), so both share one mark. After the
logo changes, regenerate them from the repository root and rebuild:

```sh
node apps/mobile/scripts/generate-app-icons.mjs
```

iOS gets light, dark and tinted icons. Android gets a white adaptive-icon
background, a themed (monochrome) icon and a white notification icon. The
splash is white in light mode and the app's dark background in dark mode.
Icon and splash changes are native, so they need a new build, not an update,
and the splash only shows its settings in release builds.

The Expo slug stays `mobile`. It only appears in expo.dev URLs, never on a
device or in the stores, and renaming it means renaming the EAS project to
match `extra.eas.projectId`. The store name is `MeadTools` (`name` in
`app.json`).

## Website links

Builds open MeadTools website links (brews, recipes, public brews, recipe
drafts and brew QR codes) on the site they use: `preview.meadtools.com` for
preview builds, `meadtools.com` for production. Android also needs
`ANDROID_APP_LINK_CERT_FINGERPRINTS` in that site's Vercel environment. See
[Mobile app links](../../docs/developer/mobile-app-links.md).

## Project shape

- The app opens without an account. `src/app/(app)` holds every screen;
  `AccountRequired` (`src/account/account-required.tsx`) wraps the ones that
  need an account in their layouts. A new screen that reads account data must
  be inside one. `sign-in` opens as a sheet over the current screen.
- `src/providers` owns app-wide API and query state.
- Native sessions are persisted with Expo SecureStore; access tokens are
  supplied to the shared API client at request time.
- Shared recipe and brew behavior comes from `packages/*`.
- Network access goes through the app-level `@meadtools/api-client` instance.
- Keep the root and mobile `expo` and `expo-router` versions in sync. Hoisted
  Expo build packages must resolve the same app config and router modules as
  the mobile app.
- Prisma, database code, Next.js modules, and web UI must not be imported.
- Generated native `ios` and `android` folders remain ignored while the app
  uses Expo Continuous Native Generation.

See the [feature plan](../../docs/plans/mobile-features.md) for product
decisions, [current test guidance](../../docs/maintainer/testing.md) for
new work and [device reports](../../docs/archive/mobile/) for dated evidence.
