import assert from "node:assert/strict";
import test from "node:test";

import { appLinkTarget } from "../src/linking/app-links";

const origins = ["https://meadtools.com", "https://preview.meadtools.com"];
const BREW = "0f8fad5b-d9cb-469f-a165-70867728950e";

test("brew QR codes and the owner's brew page open the brew", () => {
  for (const path of [
    `/brews/${BREW}`,
    `/account/brews/${BREW}`,
    `/de/brews/${BREW}`,
    `/en/account/brews/${BREW}/`
  ]) {
    assert.deepEqual(
      appLinkTarget(`https://meadtools.com${path}`, origins),
      { kind: "route", route: `/brews/${BREW}` },
      path
    );
  }
  assert.deepEqual(
    appLinkTarget(
      `https://meadtools.com/brews/${BREW.toUpperCase()}?utm=qr#x`,
      origins
    ),
    {
      kind: "route",
      route: `/brews/${BREW}`
    }
  );
});

test("recipes and public brews open their screens, with or without a language", () => {
  assert.deepEqual(appLinkTarget("https://meadtools.com/recipes/42", origins), {
    kind: "route",
    route: "/recipes/42"
  });
  assert.deepEqual(
    appLinkTarget("https://preview.meadtools.com/de/recipes/42", origins),
    { kind: "route", route: "/recipes/42" }
  );
  assert.deepEqual(
    appLinkTarget(`https://meadtools.com/de/recipes/42/brews/${BREW}`, origins),
    {
      kind: "route",
      route: `/recipes/42/brews/${BREW}`
    }
  );
});

test("MeadTools pages without an app screen open the app's start", () => {
  for (const path of [
    "/account/brews/new",
    `/account/brews/${BREW}/link`,
    "/brews/not-a-brew",
    "/recipes/0",
    "/recipes/abc",
    "/recipes/1/extra",
    "/fr/recipes/1",
    "/",
    "/account"
  ]) {
    assert.deepEqual(
      appLinkTarget(`https://meadtools.com${path}`, origins),
      { kind: "unsupported" },
      path
    );
  }
});

test("other sites, schemes and malformed links are left alone", () => {
  for (const url of [
    "https://example.com/recipes/42",
    "https://www.meadtools.com.evil.test/recipes/42",
    "https://user:pass@meadtools.com/recipes/42",
    "meadtools://recipes/42",
    "/recipes/42",
    "not a url"
  ]) {
    assert.deepEqual(appLinkTarget(url, origins), { kind: "other" }, url);
  }
});

test("tapped website links open the app's screen, its start, or as usual", async () => {
  const { redirectSystemPath } = await import("../src/app/+native-intent");
  const brew = `https://meadtools.com/brews/${BREW}`;
  assert.equal(
    redirectSystemPath({ path: brew, initial: true }),
    `/brews/${BREW}`
  );
  assert.equal(
    redirectSystemPath({
      path: "https://meadtools.com/de/recipes/7",
      initial: false
    }),
    "/recipes/7"
  );
  assert.equal(
    redirectSystemPath({
      path: "https://meadtools.com/account/brews/new",
      initial: true
    }),
    "/"
  );
  assert.equal(
    redirectSystemPath({
      path: "https://example.com/recipes/7",
      initial: true
    }),
    "https://example.com/recipes/7"
  );
  assert.equal(
    redirectSystemPath({ path: "/brews", initial: false }),
    "/brews"
  );
});

test("Android Custom Tabs name a browser, never MeadTools itself", async () => {
  const { customTabsBrowser } = await import("../src/linking/app-links");
  const app = "com.meadtools.mobile";
  assert.equal(
    customTabsBrowser(
      { preferredBrowserPackage: "com.android.chrome", browserPackages: [] },
      app
    ),
    "com.android.chrome"
  );
  assert.equal(
    customTabsBrowser(
      {
        defaultBrowserPackage: "org.mozilla.firefox",
        browserPackages: ["com.android.chrome"]
      },
      app
    ),
    "org.mozilla.firefox"
  );
  assert.equal(
    customTabsBrowser(
      {
        preferredBrowserPackage: app,
        browserPackages: [app, "com.android.chrome"]
      },
      app
    ),
    "com.android.chrome"
  );
  assert.equal(customTabsBrowser({ browserPackages: [] }, app), undefined);
});
