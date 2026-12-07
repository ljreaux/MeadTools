import assert from "node:assert/strict";
import test from "node:test";

import { MeadToolsApiError } from "@meadtools/api-client";

import { containerErrorKey } from "../src/brews/brew-containers-logic";

test("container save failures show the web's equipment messages", () => {
  for (const code of ["ASSIGNMENT_CHANGED", "VESSEL_OCCUPIED", "BREW_COMPLETE", "PREMIUM_REQUIRED", "OPERATION_CONFLICT"]) {
    assert.equal(containerErrorKey(new MeadToolsApiError(409, { error: "x", code })), `equipment.errors.${code}`);
  }
  assert.equal(containerErrorKey(new MeadToolsApiError(400, { error: "x", code: "ENTRY_MISMATCH" })), "equipment.errors.FAILED");
  assert.equal(containerErrorKey(new MeadToolsApiError(500, { error: "x" })), "equipment.errors.FAILED");
  assert.equal(containerErrorKey(new TypeError("offline")), "equipment.errors.FAILED");
});
