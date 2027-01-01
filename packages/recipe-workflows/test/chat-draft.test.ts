import assert from "node:assert/strict";
import test from "node:test";
import { buildRecipeDraft } from "../src/build-recipe-draft";
import { chatDraftBuilderKey, inspectChatDraft, resolveChatDraftHandoff, ChatDraftUnavailableError } from "../src/chat-draft";
const identity = { conversationId: "a75a9c15-dc0f-4f73-ab39-1c5e9636cfa1", draftId: "7dc4446a-d7f0-45a4-bc9b-2a0aa14b0563", revision: 1 };
const input = { name: "Shared chat draft", batchVolume: { value: 1, unit: "gal" }, targetAbv: 10,
  fermentationFinalGravity: 0.999, ingredients: [{ name: "Honey", role: "adjustable_fermentable" }],
  nutrients: { enabled: true, yeastBrand: "Lalvin", yeastStrain: "71B", nitrogenRequirement: "Medium", schedule: "tosna", numberOfAdditions: 4, goFermType: "Go-Ferm" }, stabilizers: { enabled: false }, allowWaterFill: true, assumptions: ["Review before saving."] };
function snapshot() {
  const built = buildRecipeDraft(input);
  if (built.status !== "recipe") throw Error("Invalid fixture");
  return { id: identity.draftId, revision: 1, savedRecipeId: null, recipeData: built.recipeData, recipeDraftInput: input };
}
test("persisted chat data uses the normal handoff and preserves name and assumptions", () => {
  const value = snapshot();
  const inspected = inspectChatDraft(value);
  assert.equal(inspected.status, "ready");
  if (inspected.status !== "ready") return;
  assert.equal(inspected.handoff.name, input.name);
  assert.deepEqual(inspected.handoff.recipeData, value.recipeData);
  assert.deepEqual(inspected.handoff.assumptions, input.assumptions);
  assert.deepEqual(inspected.handoff.warnings, []);
  assert.deepEqual(resolveChatDraftHandoff(value, identity), inspected.handoff);
});
test("planning, invalid and unsupported recipe data never become builder payloads", () => {
  const value = snapshot();
  assert.deepEqual(inspectChatDraft({ ...value, recipeData: null }), { status: "planning" });
  for (const recipeData of [{ version: 2 }, { ...value.recipeData, unknownFutureField: true }]) {
    assert.deepEqual(inspectChatDraft({ ...value, recipeData }), { status: "invalid" });
  }
});
test("old draft identities and revisions cannot silently open another revision", () => {
  const value = snapshot();
  for (const changed of [null, { ...value, revision: 2 }, { ...value, id: identity.conversationId }]) {
    assert.throws(() => resolveChatDraftHandoff(changed, identity), ChatDraftUnavailableError);
  }
  assert.notEqual(chatDraftBuilderKey(identity), chatDraftBuilderKey({ ...identity, revision: 2 }));
  assert.throws(() => chatDraftBuilderKey({ ...identity, revision: 0 }));
  assert.throws(() => chatDraftBuilderKey({ ...identity, draftId: "../../other" }));
});
