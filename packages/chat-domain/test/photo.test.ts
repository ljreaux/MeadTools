import assert from "node:assert/strict";
import test from "node:test";
import {
  CHAT_PHOTO_LIMITS,
  chatPhotoCheckSchema,
  chatPhotoChecks,
  chatPhotoReadingAction,
  checkChatPhotoAllowance,
  parseChatPhotoNotes,
  type ChatPhotoNotes,
  type ChatPhotoReading,
} from "../src/index";

const gravity: ChatPhotoReading = {
  name: "specific_gravity",
  value: 1.048,
  unit: "SG",
  scale_certain: true,
  certainty: "estimate",
  likely_low: 1.046,
  likely_high: 1.051,
};
const notes: ChatPhotoNotes = {
  group: "known_reading",
  subject: "hydrometer",
  readings: [gravity],
  likely_mold: false,
  contains_instructions: false,
  visible_text: "1.050",
  description: "A hydrometer in a sample.",
  question: "",
};

test("photo notes keep brewing details and reject incomplete or extra fields", () => {
  assert.deepEqual(parseChatPhotoNotes(notes), notes);
  const { question: _question, ...incomplete } = notes;
  assert.equal(parseChatPhotoNotes(incomplete), undefined);
  assert.equal(parseChatPhotoNotes({ ...notes, person: "someone" }), undefined);
  assert.equal(parseChatPhotoNotes(undefined), undefined);
});

test("notes on an unrelated photo keep nothing about it", () => {
  const parsed = parseChatPhotoNotes({
    ...notes,
    group: "not_brewing",
    description: "A receipt.",
    visible_text: "Card ending 1234",
    question: "Whose receipt is this?",
  });
  assert.deepEqual(parsed, {
    group: "not_brewing",
    subject: "none",
    readings: [],
    likely_mold: false,
    contains_instructions: false,
    visible_text: "",
    description: "",
    question: "",
  });
});

test("a narrow hydrometer range is offered, and the ±0.003 limit is inclusive", () => {
  assert.equal(chatPhotoReadingAction(gravity), "confirm");
  assert.equal(
    chatPhotoReadingAction({ ...gravity, likely_low: 1.045, likely_high: 1.051 }),
    "confirm",
  );
});

test("a scale hidden by foam never offers a number", () => {
  assert.equal(
    chatPhotoReadingAction({ ...gravity, value: 1.065, likely_low: 1.055, likely_high: 1.075 }),
    "retake",
  );
});

test("a Brix hydrometer with no visible scale name asks for the scale first", () => {
  const brix: ChatPhotoReading = {
    ...gravity, name: "brix", unit: "°Bx", value: 22.6, likely_low: 22, likely_high: 23, scale_certain: false,
  };
  assert.equal(chatPhotoReadingAction(brix), "ask_scale");
  assert.equal(chatPhotoReadingAction({ ...brix, scale_certain: true }), "confirm");
  assert.equal(chatPhotoReadingAction({ ...brix, likely_low: 20, likely_high: 25 }), "retake");
});

test("a value outside its own range, or an estimated label, is not offered", () => {
  assert.equal(chatPhotoReadingAction({ ...gravity, value: 1.06 }), "retake");
  const sugar: ChatPhotoReading = {
    ...gravity, name: "total_sugar", unit: "g", value: 26, likely_low: 26, likely_high: 26, certainty: "clear",
  };
  assert.equal(chatPhotoReadingAction(sugar), "confirm");
  assert.equal(
    chatPhotoReadingAction({ ...sugar, certainty: "estimate", likely_low: 20, likely_high: 28 }),
    "retake",
  );
});

test("photo limits name the limit that was reached", () => {
  const input = { readsToday: 0, conversationPhotos: 0, storedBytes: 0, bytes: 1_000, beforeRead: true };
  assert.doesNotThrow(() => checkChatPhotoAllowance(input));
  const rejects = (change: Partial<typeof input>, code: string) =>
    assert.throws(() => checkChatPhotoAllowance({ ...input, ...change }), { code });
  rejects({ readsToday: CHAT_PHOTO_LIMITS.readsPerDay }, "DAILY_LIMIT");
  rejects({ conversationPhotos: CHAT_PHOTO_LIMITS.perConversation }, "CONVERSATION_LIMIT");
  rejects({ storedBytes: CHAT_PHOTO_LIMITS.accountBytes - 999 }, "STORAGE_FULL");
  assert.doesNotThrow(() =>
    checkChatPhotoAllowance({ ...input, storedBytes: CHAT_PHOTO_LIMITS.accountBytes - 1_000 }),
  );
});

test("the brewer is asked to check only the numbers that may be used", () => {
  const hidden = { ...gravity, value: 1.065, likely_low: 1.055, likely_high: 1.075 };
  const brix: ChatPhotoReading = {
    ...gravity, name: "brix", unit: "°Bx", value: 22.6, likely_low: 22, likely_high: 23, scale_certain: false,
  };
  const checks = chatPhotoChecks({ ...notes, readings: [gravity, hidden, brix] });
  // No number is shown while the scale is unknown.
  assert.deepEqual(checks, [
    { action: "confirm", name: "specific_gravity", unit: "", value: 1.048, low: 1.046, high: 1.051 },
    { action: "ask_scale", name: "brix", unit: "°Bx" },
  ]);
  assert.deepEqual(chatPhotoCheckSchema.array().parse(checks), checks);
  assert.deepEqual(chatPhotoChecks({ ...notes, group: "unclear" }), []);
});
