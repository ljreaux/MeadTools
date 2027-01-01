import assert from "node:assert/strict";
import test from "node:test";
import {
  accountInfoResponseSchema,
  accountRecipeResponseSchema,
  loginSuccessResponseSchema,
  refreshTokenFailureErrorResponseSchema,
  registerRequestBodySchema,
  updateAccountInfoRequestBodySchema,
  verifyTokenRequestBodySchema,
  verifyTokenSuccessResponseSchema
} from "../src/zod/auth";

test("account updates accept profile fields and reject mixed requests with protected fields", () => {
  const profile = {
    email: "user@example.com",
    password: "new-password",
    public_username: "meadmaker",
    show_google_avatar: false
  };
  assert.deepEqual(updateAccountInfoRequestBodySchema.parse(profile), profile);
  for (const protectedFields of [
    { role: "admin" },
    { google_id: "another-account" },
    { hydro_token: "new-token" },
    { active: false }
  ]) {
    assert.equal(
      updateAccountInfoRequestBodySchema.safeParse({ ...profile, ...protectedFields }).success,
      false
    );
  }
});

test("auth schemas preserve existing successful payloads", () => {
  assert.equal(
    loginSuccessResponseSchema.safeParse({
      message: "Successfully logged in!",
      accessToken: "access",
      refreshToken: "refresh",
      role: "user",
      email: "user@example.com",
      id: 1
    }).success,
    true
  );
  assert.equal(
    registerRequestBodySchema.safeParse({
      email: "user@example.com",
      password: "password",
      public_username: "meadmaker"
    }).success,
    true
  );
  assert.equal(
    verifyTokenSuccessResponseSchema.safeParse({
      token: "access",
      accessToken: "access",
      refreshToken: "refresh",
      user: {
        id: 1,
        email: "user@example.com",
        role: "user"
      }
    }).success,
    true
  );
});

test("auth schemas preserve current literal errors and provider contract", () => {
  assert.equal(
    refreshTokenFailureErrorResponseSchema.safeParse({
      error: "Invalid refresh token"
    }).success,
    true
  );
  assert.equal(
    verifyTokenRequestBodySchema.safeParse({
      token: "google-token",
      provider: "google"
    }).success,
    true
  );
  assert.equal(
    verifyTokenRequestBodySchema.safeParse({
      token: "token",
      provider: "other"
    }).success,
    false
  );
});

test("account schema accepts current nullable and legacy recipe fields", () => {
  assert.equal(
    accountInfoResponseSchema.safeParse({
      user: {
        id: 1,
        email: "user@example.com",
        google_id: null,
        role: null,
        hydro_token: null,
        public_username: null,
        google_avatar_url: null,
        show_google_avatar: false,
        active: true,
        isGoogleUser: false
      },
      recipes: []
    }).success,
    true
  );
});

test("recipe list items keep the selected cover when the server sends one", () => {
  const cover = accountRecipeResponseSchema.pick({ cover_image_id: true });
  const cover_image_id = "00000000-0000-4000-8000-000000000001";

  assert.deepEqual(cover.parse({ cover_image_id }), { cover_image_id });
  assert.equal(cover.safeParse({ cover_image_id: null }).success, true);
  assert.equal(cover.safeParse({}).success, true);
  assert.equal(cover.safeParse({ cover_image_id: "cover" }).success, false);
});
