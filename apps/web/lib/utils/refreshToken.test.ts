import assert from "node:assert/strict";
import test from "node:test";

import jwt from "jsonwebtoken";

import {
  issueSessionTokens,
  refreshTokenBelongsToUser
} from "@/lib/auth/refresh-token";

test("requires a refresh token to belong to the requested user", () => {
  assert.equal(refreshTokenBelongsToUser({ id: 42 }, 42), true);
  assert.equal(refreshTokenBelongsToUser({ id: 7 }, 42), false);
  assert.equal(refreshTokenBelongsToUser("unexpected-token-payload", 42), false);
});

test("session tokens belong to the user and the refresh token outlives the access token", () => {
  const previous = {
    access: process.env.ACCESS_TOKEN_SECRET,
    refresh: process.env.REFRESH_TOKEN_SECRET
  };
  process.env.ACCESS_TOKEN_SECRET = "test-access-secret";
  process.env.REFRESH_TOKEN_SECRET = "test-refresh-secret";
  try {
    const tokens = issueSessionTokens(42);
    const access = jwt.verify(tokens.accessToken, "test-access-secret") as jwt.JwtPayload;
    const refresh = jwt.verify(tokens.refreshToken, "test-refresh-secret") as jwt.JwtPayload;
    assert.equal(access.id, 42);
    assert.equal(refreshTokenBelongsToUser(refresh, 42), true);
    const days = (payload: jwt.JwtPayload) => (payload.exp! - payload.iat!) / 86_400;
    assert.equal(days(access), 7);
    assert.equal(days(refresh), 90);
  } finally {
    if (previous.access === undefined) delete process.env.ACCESS_TOKEN_SECRET;
    else process.env.ACCESS_TOKEN_SECRET = previous.access;
    if (previous.refresh === undefined) delete process.env.REFRESH_TOKEN_SECRET;
    else process.env.REFRESH_TOKEN_SECRET = previous.refresh;
  }
});
