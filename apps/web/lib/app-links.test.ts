import assert from "node:assert/strict";
import test from "node:test";

import {
  androidAssetLinks,
  androidCertFingerprints,
  appLinkComponents,
  appleAppSiteAssociation
} from "./app-links";

const FINGERPRINT = Array.from({ length: 32 }, (_, i) =>
  i.toString(16).padStart(2, "0").toUpperCase()
).join(":");

test("the iOS association names the app and its link paths", async () => {
  const response = appleAppSiteAssociation();
  assert.equal(response.headers.get("content-type"), "application/json");
  const body = await response.json();
  const [detail] = body.applinks.details;
  assert.deepEqual(detail.appIDs, ["2587K5SRC6.com.meadtools.mobile"]);
  const paths = detail.components.map(
    (component: { "/": string }) => component["/"]
  );
  for (const path of [
    "/brews/*",
    "/account/brews/*",
    "/recipes/*",
    "/recipes/*/brews/*",
    "/recipe-draft",
    "/de/recipes/*"
  ]) {
    assert.ok(paths.includes(path), path);
  }
});

test("pages the app has no screen for are excluded before the paths that would match them", () => {
  const components = appLinkComponents();
  for (const prefix of ["", "/de"]) {
    const index = (path: string) =>
      components.findIndex(
        (component) => component["/"] === `${prefix}${path}`
      );
    assert.equal(components[index("/account/brews/new")]?.exclude, true);
    assert.equal(components[index("/account/brews/*/link")]?.exclude, true);
    assert.ok(index("/account/brews/new") < index("/account/brews/*"));
    assert.ok(index("/account/brews/*/link") < index("/account/brews/*"));
  }
});

test("Android fingerprints are normalized and malformed ones dropped", () => {
  assert.deepEqual(
    androidCertFingerprints(
      `${FINGERPRINT.toLowerCase()}, nope ${FINGERPRINT}`
    ),
    [FINGERPRINT]
  );
  assert.deepEqual(androidCertFingerprints(undefined), []);
});

test("asset links list the app's signing keys, or are missing until one is configured", async () => {
  assert.equal(androidAssetLinks("").status, 404);
  const response = androidAssetLinks(FINGERPRINT);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/json");
  assert.deepEqual(await response.json(), [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "com.meadtools.mobile",
        sha256_cert_fingerprints: [FINGERPRINT]
      }
    }
  ]);
});
