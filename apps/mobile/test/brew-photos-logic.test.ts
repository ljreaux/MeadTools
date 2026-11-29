import assert from "node:assert/strict";
import test from "node:test";

import { MeadToolsApiError } from "@meadtools/api-client";
import { BREW_IMAGE_LIMITS, BrewImageError } from "@meadtools/brew-domain/images";

import {
  MAX_UPLOAD_BASE64,
  photoAccess,
  photoErrorCode,
  preparePhotoUpload,
  uploadSize
} from "../src/brews/brew-photos-logic";

test("photos are resized to the display edge and never enlarged", () => {
  assert.deepEqual(uploadSize({ width: 4000, height: 3000 }), { width: 1600, height: 1200 });
  assert.deepEqual(uploadSize({ width: 3000, height: 4000 }), { width: 1200, height: 1600 });
  assert.deepEqual(uploadSize({ width: 800, height: 600 }), { width: 800, height: 600 });
});

test("encoding steps down in quality until the photo fits, like the web", async () => {
  const calls: number[] = [];
  const big = "A".repeat(MAX_UPLOAD_BASE64 + 4);
  const result = await preparePhotoUpload({ width: 4000, height: 3000 }, async (size, quality) => {
    assert.deepEqual(size, { width: 1600, height: 1200 });
    calls.push(quality);
    return quality > 0.6 ? big : "AAAA";
  });
  assert.deepEqual(calls, [0.85, 0.7, 0.5]);
  assert.deepEqual(result, { content_type: "image/jpeg", base64: "AAAA" });
  await assert.rejects(preparePhotoUpload({ width: 100, height: 100 }, async () => big), (error) =>
    error instanceof BrewImageError && error.code === "IMAGE_TOO_LARGE");
});

test("oversized, huge or broken photos are refused before encoding", async () => {
  const never = async () => assert.fail("encode should not run");
  for (const [photo, code] of [
    [{ width: 1000, height: 1000, fileSize: BREW_IMAGE_LIMITS.originalBytes + 1 }, "IMAGE_TOO_LARGE"],
    [{ width: 8000, height: 6000 }, "IMAGE_TOO_LARGE"],
    [{ width: 0, height: 100 }, "INVALID_IMAGE"]
  ] as const) {
    await assert.rejects(preparePhotoUpload(photo, never), (error) => error instanceof BrewImageError && error.code === code);
  }
  await assert.rejects(preparePhotoUpload({ width: 10, height: 10 }, async () => null), (error) =>
    error instanceof BrewImageError && error.code === "INVALID_IMAGE");
});

test("errors map to the web's codes", () => {
  assert.equal(photoErrorCode(new MeadToolsApiError(429, { error: "Too many", code: "RATE_LIMITED" })), "RATE_LIMITED");
  assert.equal(photoErrorCode(new MeadToolsApiError(500, { error: "Oops" })), "UPLOAD_FAILED");
  assert.equal(photoErrorCode(new BrewImageError("INVALID_IMAGE")), "INVALID_IMAGE");
  assert.equal(photoErrorCode(new TypeError("Network request failed")), "UPLOAD_FAILED");
});

test("access: Premium, storage and the per-brew limit", () => {
  assert.deepEqual(photoAccess({ canUpload: true, canSetCover: true, imageCount: 3 }), {
    canUpload: true, atLimit: false, premiumRequired: false, uploadsUnavailable: false, canSetCover: true
  });
  assert.equal(photoAccess({ canUpload: true, canSetCover: true, imageCount: 20 }).canUpload, false);
  assert.equal(photoAccess({ canUpload: true, canSetCover: true, imageCount: 20 }).atLimit, true);
  assert.equal(photoAccess({ canUpload: false, canSetCover: false, imageCount: 2 }).premiumRequired, true);
  assert.equal(photoAccess({ canUpload: false, canSetCover: true, imageCount: 2 }).uploadsUnavailable, true);
});
