import { scrubBreadcrumb, scrubEvent } from "./scrub";

type ReportingInput = {
  dsn: string | undefined;
  isDevelopment: boolean;
  /** EXPO_PUBLIC_SENTRY_DEV=1 turns reporting on in a development build. */
  developmentOptIn: string | undefined;
  update: {
    channel: string | null;
    updateId: string | null;
    runtimeVersion: string | null;
    isEmbeddedLaunch: boolean;
  };
};

/**
 * Sentry options for this build, or null when crash reporting is off: no DSN
 * is configured, or it is a development build that hasn't opted in.
 */
export function crashReportingOptions({
  dsn,
  isDevelopment,
  developmentOptIn,
  update
}: ReportingInput) {
  const trimmedDsn = dsn?.trim();
  if (!trimmedDsn) return null;
  if (isDevelopment && developmentOptIn !== "1") return null;

  return {
    dsn: trimmedDsn,
    // The EAS update channel names the build profile (preview, production).
    environment: update.channel ?? (isDevelopment ? "development" : "local"),
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    maxBreadcrumbs: 50,
    // The native iOS SDK records its own HTTP breadcrumbs, which skip
    // beforeBreadcrumb and land in native crash reports. The JavaScript
    // fetch breadcrumbs, filtered by scrubBreadcrumb, cover the same requests.
    enableNetworkBreadcrumbs: false,
    // Errors and crashes only: no performance tracing or session replay.
    tracesSampleRate: 0,
    initialScope: {
      tags: {
        update_id: update.isEmbeddedLaunch
          ? "embedded"
          : (update.updateId ?? "none"),
        update_channel: update.channel ?? "none",
        runtime_version: update.runtimeVersion ?? "none"
      }
    },
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb
  };
}
