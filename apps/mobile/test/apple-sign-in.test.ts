import assert from "node:assert/strict";
import test from "node:test";

import { MeadToolsApiError } from "@meadtools/api-client";

import { appleSignInErrorKey } from "../src/auth/apple-errors";
import appConfig from "../app.json";

test("names Apple sign-in failures the person can act on", () => {
  assert.equal(
    appleSignInErrorKey(new MeadToolsApiError(400, { error: "Apple did not share an email address" })),
    "mobileAuth.appleNoEmail"
  );
  assert.equal(
    appleSignInErrorKey(new MeadToolsApiError(409, { error: "Account is linked to another Apple ID" })),
    "mobileAuth.appleLinkedElsewhere"
  );
  assert.equal(appleSignInErrorKey(new MeadToolsApiError(401, { error: "Invalid Apple token" })), "mobileAuth.appleError");
  assert.equal(appleSignInErrorKey(new Error("native failure")), "mobileAuth.appleError");
});

test("enables the Sign in with Apple capability for the iOS app", () => {
  assert.equal(appConfig.expo.ios.usesAppleSignIn, true);
  assert.ok(appConfig.expo.plugins.includes("expo-apple-authentication"));
});
