import type { ComponentType } from "react";
import * as Sentry from "@sentry/react-native";
import * as Updates from "expo-updates";

import { crashReportingOptions } from "./options";

// Runs on import, before the first screen renders, so start-up errors are
// reported too. Import this module first in the root layout.
const options = crashReportingOptions({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  isDevelopment: __DEV__,
  developmentOptIn: process.env.EXPO_PUBLIC_SENTRY_DEV,
  update: Updates
});

if (options) {
  Sentry.init(options);
  // initialScope stays on the JavaScript side; setTags also reaches the
  // native SDK, so native crash reports carry the update tags too.
  Sentry.setTags(options.initialScope.tags);
}

/** Whether this build sends crash reports. */
export const crashReportingEnabled = options !== null;

/**
 * Test reports are offered on preview builds and in development builds that
 * opted in, never in production.
 */
export const crashReportTestsAvailable =
  crashReportingEnabled && (Updates.channel === "preview" || __DEV__);

/** Wraps the root component so React render errors are reported. */
export function withCrashReporting(
  Component: ComponentType<Record<string, unknown>>
) {
  return crashReportingEnabled ? Sentry.wrap(Component) : Component;
}

/** Sends a handled JavaScript error, to check that reports arrive. */
export function sendTestError() {
  Sentry.captureException(
    new Error("MeadTools test error from the Account screen")
  );
}

/** Crashes the app in native code, to check native crash reports. */
export function crashForTest() {
  Sentry.nativeCrash();
}
