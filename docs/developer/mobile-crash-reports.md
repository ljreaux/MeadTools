# Mobile crash reports

The Mobile app reports JavaScript errors and native crashes to Sentry, in its own project in the same organization as the web app. Reporting is errors only: no performance tracing, session replay, screenshots or logs.

## Where the code is

| File                                         | What it does                                                               |
| -------------------------------------------- | -------------------------------------------------------------------------- |
| `apps/mobile/src/crash-reporting/sentry.ts`  | Starts Sentry on import, wraps the root layout, and holds the test actions |
| `apps/mobile/src/crash-reporting/options.ts` | Decides whether a build reports and builds its options and tags            |
| `apps/mobile/src/crash-reporting/scrub.ts`   | Removes personal data from every event and breadcrumb                      |
| `apps/mobile/app.config.ts`                  | `withSentryUploads` adds the source map and debug symbol upload to builds  |
| `apps/mobile/metro.config.js`                | Gives each bundle a debug ID so reports match their source maps            |

The root layout imports `@/crash-reporting/sentry` before anything else, so errors during start-up are reported.

## When a build reports

A build reports when `EXPO_PUBLIC_SENTRY_DSN` is set. Development builds also need `EXPO_PUBLIC_SENTRY_DEV=1`, so Metro sessions don't fill the project. Without a DSN, Sentry never starts.

Each event's environment is the update channel (`preview` or `production`). Tags name the running update (`update_id`, or `embedded` for the build's own code), `update_channel` and `runtime_version`. The SDK also adds the app version and build, OS and device model, and an `ota_updates` context.

## What is sent, and what isn't

Record any change here; the App Store privacy label and the Google Play Data safety form follow this list.

Sent:

- the error message and stack trace, or the native crash report;
- app version, build number, update ID, channel and runtime version;
- OS version, device model and other technical device details;
- up to 50 breadcrumbs: screens visited (paths only), native screen changes (view controller names) and network requests (method, status and path only);
- a random installation ID that the native SDK creates, which Sentry uses to count affected installs. It isn't linked to the MeadTools account and resets when the app is reinstalled;
- session starts and ends, for the crash-free rate.

Removed before sending (`scrub.ts`):

- the user, request data and server name;
- the device name, which is often the owner's name;
- email addresses, bearer tokens and JWTs in messages and exceptions;
- URL query strings, fragments and credentials, and route query strings;
- console breadcrumbs, and touch breadcrumbs, whose labels include brew and recipe names.

Native crashes are sent by the native SDK on the next launch and skip `beforeSend`. That's why `enableNetworkBreadcrumbs` is off (native HTTP breadcrumbs would skip the scrubber) and the update tags are set with `setTags`, which reaches the native SDK. Device names aren't collected on iOS. On the simulator, native frames include the Mac's file paths; real devices use app container paths.

Sentry's servers derive a rough location (country and city) from the connection unless the project's **Prevent Storing of IP Addresses** setting is on.

`sendDefaultPii` is off and the SDK never infers the IP address. Reports aren't linked to a MeadTools account. For the store forms this is crash and diagnostic data, not linked to the user, not used for tracking.

## Setting it up

Mobile reports to the `meadtools-mobile` project in the same Sentry organization as the web app. In EAS, set these for the `preview` and `production` environments:

| Variable                 | Value                                                         | Visibility |
| ------------------------ | ------------------------------------------------------------- | ---------- |
| `EXPO_PUBLIC_SENTRY_DSN` | The project's DSN                                             | Plain text |
| `SENTRY_ORG`             | The organization slug                                         | Plain text |
| `SENTRY_PROJECT`         | The Mobile project slug                                       | Plain text |
| `SENTRY_AUTH_TOKEN`      | An organization auth token with release and source map scopes | Sensitive  |

All four must be set together. With `SENTRY_ORG` and `SENTRY_PROJECT` set, builds upload source maps and debug symbols, and that step fails without the token. The update jobs in both EAS workflows set `upload_sentry_sourcemaps`, so they need the same variables.

## Testing reports

On a preview build, long-press the version line at the bottom of **Account**. The dialog sends a handled test error, or crashes the app in native code; a native crash is sent when the app next opens. Production builds don't offer the dialog.

To inspect events without Sentry, point `EXPO_PUBLIC_SENTRY_DSN` at a local listener, for example `http://key@127.0.0.1:9999/1`, in a local Release build, and read the envelopes it receives.

## Change it safely

- Add a scrub test for any new field that could carry personal data.
- Turning on tracing, replay, screenshots or logs changes what is collected; update the store forms first.
- Keep the plugin conditional. A build that includes it without a token fails.
