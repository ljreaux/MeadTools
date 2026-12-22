/**
 * The over-the-air update the app is running. Tapping the version line on the
 * Account screen shows it. Testers quote it when they report a problem, so it names
 * the exact JavaScript they ran. It is null for the code embedded in the
 * build and for development builds, which load JavaScript from Metro.
 */
export function runningUpdateLabel(update: {
  updateId: string | null;
  isEmbeddedLaunch: boolean;
}): string | null {
  if (update.isEmbeddedLaunch || !update.updateId) return null;
  // Update IDs are time-ordered UUIDs, so their first characters repeat for
  // updates published within a minute or so. The end is random.
  return update.updateId.replaceAll("-", "").slice(-8);
}

/**
 * The app version with its store build number, such as "0.1.0 (6)". EAS
 * numbers builds remotely, so only the installed app knows its own; two
 * tester builds of one version differ only here.
 */
export function appVersionLabel(version: string, build: string | null) {
  return build ? `${version} (${build})` : version;
}
