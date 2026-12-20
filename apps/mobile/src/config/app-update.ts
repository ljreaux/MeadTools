/**
 * The over-the-air update the app is running, for the version line on the
 * Account screen. Testers quote it when they report a problem, so it names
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
