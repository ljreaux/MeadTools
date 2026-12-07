import assert from "node:assert/strict";
import test from "node:test";

import { MeadToolsApiError } from "@meadtools/api-client";

import { ConnectionError } from "../src/api/errors";
import { readScan, scanFailure, scanOrigins } from "../src/brews/brew-qr-logic";

const id = "11111111-1111-4111-8111-111111111111";
const web = "http://localhost:3000";
const origins = scanOrigins(web, "http://10.0.2.2:3000");

test("the scanner accepts production, the configured site and the emulator's API host", () => {
  assert.deepEqual(origins, ["https://meadtools.com", "https://www.meadtools.com", web, "http://10.0.2.2:3000"]);
  assert.equal(scanOrigins("https://meadtools.com", "https://meadtools.com").length, 2);
});

test("brew links keep a website address for brews the app cannot open", () => {
  assert.deepEqual(readScan(`https://meadtools.com/de/brews/${id}`, origins, web), {
    kind: "brew",
    id,
    webUrl: `https://meadtools.com/de/brews/${id}`
  });
  assert.deepEqual(readScan(`meadtools://brews/${id}`, origins, web), {
    kind: "brew",
    id,
    webUrl: `${web}/brews/${id}`
  });
  assert.deepEqual(readScan(`http://localhost:3000/brews/${id}`, origins, web).kind, "brew");
});

test("other codes are not brew links", () => {
  for (const data of [`https://elsewhere.com/brews/${id}`, "WIFI:S:home;T:WPA;P:secret;;", "hello", ""]) {
    assert.deepEqual(readScan(data, origins, web), { kind: "other" });
  }
});

test("brews the account cannot open are told apart from connection problems", () => {
  assert.equal(scanFailure(new MeadToolsApiError(404, { error: "Not found" })), "notOwned");
  assert.equal(scanFailure(new MeadToolsApiError(403, { error: "Forbidden" })), "notOwned");
  assert.equal(scanFailure(new MeadToolsApiError(500, { error: "Server error" })), "failed");
  assert.equal(scanFailure(new ConnectionError(new Error("Network request failed"))), "offline");
  assert.equal(scanFailure(new TypeError("code bug")), "failed");
});
