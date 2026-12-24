# Mobile app links

When MeadTools Mobile is installed, tapping a MeadTools website link opens the matching screen in the app: iOS Universal Links and Android App Links. Without the app, the same link opens the website. Brew QR codes scanned with the phone's own camera use the same links, so they open the brew in the app too.

## Which pages open in the app

Each path also works under a language prefix such as `/de`.

| Website path                                               | App screen                                                                       |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `/brews/<id>` (printed QR codes) and `/account/brews/<id>` | The brew                                                                         |
| `/recipes/<id>`                                            | The recipe: your own, or another brewer's public recipe                          |
| `/recipes/<id>/brews/<brew-id>`                            | A public brew                                                                    |
| `/recipe-draft#…`                                          | The recipe draft from chat or MCP ([draft handoff](mcp-recipe-draft-handoff.md)) |

Every other page stays on the website. `/account/brews/new` and the hydrometer link page under a brew are left out on purpose.

A brew link for a brew the account can't open, such as another brewer's public brew from its QR code, shows **Brew not found** with **Open on the website**. That button and the scanner's matching button open the page in an in-app browser (`src/linking/web-page.ts`). The system browser would hand a link the app handles straight back to the app. On Android the Custom Tab names its browser package for the same reason.

Brew, recipe and public brew screens have an identity per ID (`getId` in their stack layouts), so a link to another brew opens that brew even when a brew screen is already open in its tab. If the app opens a MeadTools page it has no screen for, it shows its start screen. Signed out, the app shows sign-in and doesn't keep the link.

## Where the list lives

The paths are in three places; change them together:

| File                                         | What it does                                                                                                      |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `apps/web/lib/app-links.ts`                  | Serves `/.well-known/apple-app-site-association` (the iOS path list) and `/.well-known/assetlinks.json` (Android) |
| `apps/mobile/app.config.ts` (`withAppLinks`) | iOS associated domain and Android intent filters, built into the native app                                       |
| `apps/mobile/src/linking/app-links.ts`       | Maps a tapped link to an app route, through `src/app/+native-intent.tsx`                                          |

iOS reads the web's file when the app is installed or updated, so a change to the path list reaches existing installs only after that. Android's intent filters change only with a new build.

## Which website a build opens

A build opens links on the website it uses: the host of `EXPO_PUBLIC_MEADTOOLS_API_URL`, or `meadtools.com` when that's unset. Preview builds open `preview.meadtools.com` links and production builds open `meadtools.com` links. Builds that use a local server open none, because Apple and Google can only check files on public HTTPS sites. `www.meadtools.com` redirects to `meadtools.com`, and the link files can't be reached through a redirect, so `www` links open the website.

## Setting it up

**iOS** needs nothing per deployment. The file names the Apple Team ID and bundle ID. On EAS, the iOS build turns on the Associated Domains capability for the app ID.

**Android** checks the app's signing key against `assetlinks.json`. Set `ANDROID_APP_LINK_CERT_FINGERPRINTS` in each Vercel environment to the SHA-256 fingerprints of the builds that use it, separated by commas:

- **Preview:** the EAS upload key of preview builds (`eas credentials -p android`, the preview profile, **SHA256 Fingerprint**).
- **Production:** all three Play App Signing keys from Play Console (**Protected with Play → App signing**): the classical key, the post-quantum key, and the key under **Previous app signing keys**, which Android 16 and older use. Add the upload key too if you install EAS builds directly.

Google sign-in needs the same keys: one Android OAuth client in Google Cloud for each key's SHA-1.

Without a fingerprint the file is 404 and Android opens links in the browser. Fingerprints are public, but they change only when a key does, so keep them in Vercel rather than in code. Android checks the file when the app is installed.

## Testing

- **Unit tests:** `apps/web/lib/app-links.test.ts` covers the files. `apps/mobile/test/app-links.test.ts` and `app-config.test.ts` cover the path mapping, language prefixes, unsupported paths and the Android patterns.
- **On a simulator or emulator,** the website has to be public over HTTPS. Point a Release build's `EXPO_PUBLIC_MEADTOOLS_API_URL` at a public HTTPS address of your local server (for example a tunnel) and run `npx expo prebuild` with the same variables first, so the native project picks up the new domain. Then open a link with `xcrun simctl openurl booted https://<host>/recipes/<id>`, or on Android `adb shell am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d "https://<host>/recipes/<id>"`.
- **Android without a fingerprint:** `adb shell pm set-app-links-user-selection --user cur --package com.meadtools.mobile true <host>` lets a test build open the links, and `adb shell pm get-app-links com.meadtools.mobile` shows whether the domain was verified.
- **On tester builds,** check links from Messages, Mail and a browser, a brew QR code scanned with the camera, and the website after uninstalling the app.
