import assert from "node:assert/strict";
import test from "node:test";

import { supportedLocales } from "@meadtools/i18n";

import {
  appLinkHost,
  getGoogleIosUrlScheme,
  withAppLinks,
  withSupportedLocales
} from "../app.config";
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
      Array.isArray(plugin) &&
      (plugin[0] === "expo-image-picker" || plugin[0] === "expo-camera")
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

test("builds open links on the website they use, and local builds none", () => {
  assert.equal(appLinkHost(undefined), "meadtools.com");
  assert.equal(
    appLinkHost("https://preview.meadtools.com/"),
    "preview.meadtools.com"
  );
  for (const local of [
    "http://localhost:3000",
    "https://localhost",
    "http://10.0.0.12:3000",
    "https://my-mac.local",
    "https://meadtools.com:8443"
  ]) {
    assert.equal(appLinkHost(local), null, local);
  }
});

test("links open the app only for pages it has screens for", () => {
  const base = { name: "MeadTools", slug: "mobile" };
  assert.deepEqual(withAppLinks(base, null), base);

  const config = withAppLinks(
    { ...base, ios: { bundleIdentifier: "com.meadtools.mobile" } },
    "meadtools.com"
  );
  assert.deepEqual(config.ios?.associatedDomains, ["applinks:meadtools.com"]);
  assert.equal(config.ios?.bundleIdentifier, "com.meadtools.mobile");
  const [filter] = config.android?.intentFilters ?? [];
  assert.equal(filter?.autoVerify, true);
  const data = Array.isArray(filter?.data) ? filter.data : [];
  assert.ok(
    data.every(
      (entry) => entry.scheme === "https" && entry.host === "meadtools.com"
    )
  );

  // Android's "." matches any character, so test the patterns the way Android does.
  const patterns = data.map((entry) => new RegExp(`^${entry.pathPattern}$`));
  const opens = (path: string) =>
    patterns.some((pattern) => pattern.test(path));
  const brew = "0f8fad5b-d9cb-469f-a165-70867728950e";
  for (const path of [
    `/brews/${brew}`,
    `/account/brews/${brew}`,
    `/de/account/brews/${brew}`,
    "/recipes/12",
    `/recipes/12/brews/${brew}`,
    "/de/recipe-draft"
  ]) {
    assert.ok(opens(path), path);
  }
  for (const path of [
    "/account/brews/new",
    `/account/brews/${brew}/link`,
    "/account",
    "/public-recipes",
    "/fr/recipes/12"
  ]) {
    assert.ok(!opens(path), path);
  }
});
