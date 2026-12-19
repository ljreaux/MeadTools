import assert from "node:assert/strict";
import test from "node:test";

import { supportedLocales } from "@meadtools/i18n";

import { getGoogleIosUrlScheme, withSupportedLocales } from "../app.config";
import appJson from "../app.json";

test("Android back keeps working after the keyboard has been shown", () => {
  // With the legacy back key path (enableOnBackInvokedCallback="false"), Gboard
  // keeps the input connection of a text field after its screen is gone and
  // swallows every later back press. Predictive back routes back through the
  // app's own callback instead.
  assert.equal(appJson.expo.android.predictiveBackGestureEnabled, true);
});

test("preview and simulator development can load without local Google OAuth", () => {
  assert.equal(
    getGoogleIosUrlScheme({ buildProfile: "preview" }),
    "com.googleusercontent.apps.000000000000-ci"
  );
  assert.equal(
    getGoogleIosUrlScheme({ buildProfile: "development-simulator" }),
    "com.googleusercontent.apps.000000000000-ci"
  );
});

test("configured Google sign-in keeps its own native URL scheme", () => {
  assert.equal(
    getGoogleIosUrlScheme({
      clientId: "123-abc.apps.googleusercontent.com",
      buildProfile: "preview"
    }),
    "com.googleusercontent.apps.123-abc"
  );
});

test("missing or invalid production Google configuration still fails", () => {
  assert.throws(
    () => getGoogleIosUrlScheme({ buildProfile: "production" }),
    /EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID/
  );
  assert.throws(
    () =>
      getGoogleIosUrlScheme({
        clientId: "invalid",
        buildProfile: "preview"
      }),
    /EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID/
  );
});

test("camera plugins share one camera text and never ask for the microphone", () => {
  const plugins = appJson.expo.plugins.filter(
    (plugin): plugin is [string, Record<string, unknown>] =>
      Array.isArray(plugin) && (plugin[0] === "expo-image-picker" || plugin[0] === "expo-camera")
  );
  assert.equal(plugins.length, 2);
  const [picker, camera] = plugins.map(([, options]) => options);
  assert.equal(picker.cameraPermission, camera.cameraPermission);
  assert.equal(picker.microphonePermission, false);
  assert.equal(camera.microphonePermission, false);
  assert.equal(camera.recordAudioAndroid, false);
});

test("native builds declare the shared supported languages", () => {
  // iOS draws its own controls (date pickers, menus) in English unless the
  // bundle declares German; Android 13+ offers only declared languages in the
  // per-app language setting.
  const plugins = withSupportedLocales(appJson.expo.plugins);
  const localization = plugins.find(
    (plugin) => Array.isArray(plugin) && plugin[0] === "expo-localization"
  );
  assert.deepEqual(localization, [
    "expo-localization",
    { supportedLocales: [...supportedLocales] }
  ]);
  assert.ok(supportedLocales.includes("de"));
  assert.equal(plugins.length, appJson.expo.plugins.length);
});
