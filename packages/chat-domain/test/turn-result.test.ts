import assert from "node:assert/strict";
import test from "node:test";
import {
  brewActionEntryInput,
  brewActionFromTurn,
  chatTurnResultSchema,
  parseChatPhotoValue
} from "../src/index";
import { chatTurnSubmissionSchema } from "../src/stream";

const proposal = {
  version: 1,
  kind: "create_brew_entry",
  target: {
    brewId: "11111111-1111-4111-8111-111111111111",
    brewLabel: "Brew: Summer"
  },
  summary: "Log gravity 1.010.",
  entry: { type: "GRAVITY", gravity: 1.01 }
} as const;
const prepared = (result: unknown, status = "ok") => ({
  toolName: "prepare_brew_action",
  result: { status, result }
});

test("a reply from an older server, or with a part this client can't read, still gives the answer", () => {
  assert.equal(chatTurnResultSchema.parse({ answer: "Hi" }).answer, "Hi");
  const odd = chatTurnResultSchema.parse({
    answer: "Hi",
    photoChecks: [{ action: "new" }],
    usage: { provider: 1 }
  });
  assert.deepEqual(
    [odd.answer, odd.photoChecks, odd.usage],
    ["Hi", [], undefined]
  );
});

test("the newest valid brew entry is offered; failed and malformed ones are not", () => {
  const newer = { ...proposal, entry: { type: "NOTE", note: "Racked" } };
  assert.deepEqual(
    brewActionFromTurn({ toolResults: [prepared(proposal), prepared(newer)] })
      ?.entry,
    newer.entry
  );
  assert.equal(
    brewActionFromTurn({
      toolResults: [
        prepared(proposal, "error"),
        prepared({ ...proposal, entry: { type: "DELETE" } }),
        { toolName: "get_brew", result: { status: "ok", result: proposal } }
      ]
    }),
    undefined
  );
});

test("saving a proposal again keeps the same entry ID", () => {
  const id = "22222222-2222-4222-8222-222222222222";
  assert.deepEqual(
    brewActionEntryInput(proposal, id),
    brewActionEntryInput(proposal, id)
  );
  assert.equal(brewActionEntryInput(proposal, id).client_entry_id, id);
});

test("a message needs text or a photo", () => {
  const ids = {
    conversationId: proposal.target.brewId,
    clientMessageId: "22222222-2222-4222-8222-222222222222"
  };
  const photo = { content_type: "image/jpeg", base64: "AAAA" };
  assert.equal(
    chatTurnSubmissionSchema.safeParse({ ...ids, message: " " }).success,
    false
  );
  assert.equal(
    chatTurnSubmissionSchema.safeParse({ ...ids, message: "", photo }).success,
    true
  );
});

test("corrected numbers accept a decimal comma and reject anything else", () => {
  assert.deepEqual(["1,050", " 12 ", "", "abc"].map(parseChatPhotoValue), [
    "1.050",
    "12",
    undefined,
    undefined
  ]);
});
