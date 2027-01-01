import Constants from "expo-constants";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";

import { customTabsBrowser } from "@/linking/app-links";

/**
 * Opens a MeadTools website page inside the app. The system browser would
 * hand pages the app has screens for straight back to the app (Universal
 * Links and App Links), so pages it can't show, such as another brewer's
 * public brew reached by its QR code, open here instead.
 *
 * On Android the Custom Tab names its browser: without one, Android resolves
 * the link like any other and picks MeadTools again.
 */
export async function openWebPageInApp(url: string) {
  if (Platform.OS !== "android") {
    await WebBrowser.openBrowserAsync(url);
    return;
  }
  const browsers = await WebBrowser.getCustomTabsSupportingBrowsersAsync();
  const browserPackage = customTabsBrowser(
    browsers,
    Constants.expoConfig?.android?.package ?? null
  );
  await WebBrowser.openBrowserAsync(
    url,
    browserPackage ? { browserPackage } : undefined
  );
}
