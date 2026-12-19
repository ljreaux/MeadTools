import assert from "node:assert/strict";
import test from "node:test";

import { setFirstMessage, takeFirstMessage } from "../src/chat/first-message";

test("a new conversation's first message is sent once, by its own thread", () => {
  setFirstMessage("a", "How much honey for 5 gallons?");
  setFirstMessage("b", "Other");
  assert.equal(takeFirstMessage("a"), "How much honey for 5 gallons?");
  assert.equal(takeFirstMessage("a"), undefined);
  assert.equal(takeFirstMessage("b"), "Other");
  assert.equal(takeFirstMessage("missing"), undefined);
});
