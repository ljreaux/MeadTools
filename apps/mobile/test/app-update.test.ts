import assert from "node:assert/strict";
import test from "node:test";

import { appVersionLabel, runningUpdateLabel } from "../src/config/app-update";
import appJson from "../app.json";
import easJson from "../eas.json";

test("a downloaded update is named by the random end of its ID", () => {
  assert.equal(
    runningUpdateLabel({
      updateId: "01a29583-052a-71e8-8dea-6b779d72a4a0",
      isEmbeddedLaunch: false
    }),
    "9d72a4a0"
  );
  // Two updates published seconds apart share their time-ordered start.
  assert.notEqual(
    runningUpdateLabel({
      updateId: "01a29583-1111-7000-8000-000000000001",
      isEmbeddedLaunch: false
    }),
    runningUpdateLabel({
      updateId: "01a29583-2222-7000-8000-000000000002",
      isEmbeddedLaunch: false
    })
  );
});

test("the code embedded in the build and development builds show no update", () => {
  assert.equal(
    runningUpdateLabel({
      updateId: "0f3c9a12-7b4e-4d1a-9c2b-5e6f7a8b9c0d",
      isEmbeddedLaunch: true
    }),
    null
  );
  assert.equal(
    runningUpdateLabel({ updateId: null, isEmbeddedLaunch: false }),
    null
  );
});

test("the version names the store build when there is one", () => {
  assert.equal(appVersionLabel("0.1.0", "6"), "0.1.0 (6)");
  assert.equal(appVersionLabel("0.1.0", null), "0.1.0");
});

test("Android production builds go to internal testing, never straight to the store", () => {
  assert.equal(easJson.submit.production.android.track, "internal");
});

test("updates only reach builds with the same native code", () => {
  // The fingerprint policy changes the runtime version whenever native code,
  // native dependencies or native config change, so an update can't reach a
  // build that lacks what its JavaScript needs.
  assert.deepEqual(appJson.expo.runtimeVersion, { policy: "fingerprint" });
  assert.equal(
    appJson.expo.updates.url,
    `https://u.expo.dev/${appJson.expo.extra.eas.projectId}`
  );
});

test("each store-bound profile has its own update channel and environment", () => {
  // The fingerprint and update jobs must use the build's environment, or their
  // runtime versions won't match the builds they are meant for.
  assert.equal(easJson.build.preview.channel, "preview");
  assert.equal(easJson.build.preview.environment, "preview");
  assert.equal(easJson.build.production.channel, "production");
  assert.equal(easJson.build.production.environment, "production");
});
