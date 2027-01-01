import assert from "node:assert/strict";
import test from "node:test";
import { buildRecipeDraft } from "@meadtools/recipe-workflows";
import { chatDraftBuilderKey, resolveChatDraftHandoff } from "@meadtools/recipe-workflows/chat-draft";
import { openedRecipeDraft } from "../src/recipes/open-recipe-draft";
import { createRecipeDraftStore } from "../src/recipes/recipe-draft-store";
import { ACCOUNT_A, ACCOUNT_B, createMemoryFileSystem } from "./support/outbox-fakes";

test("chat draft edits stay with their account and immutable revision", async () => {
  const store = createRecipeDraftStore(createMemoryFileSystem().fileSystem);
  const identity = { conversationId: "a75a9c15-dc0f-4f73-ab39-1c5e9636cfa1", draftId: "7dc4446a-d7f0-45a4-bc9b-2a0aa14b0563", revision: 1 };
  const built = buildRecipeDraft({ batchVolume: { value: 1, unit: "gal" }, targetAbv: 10, fermentationFinalGravity: 0.999,
    ingredients: [{ name: "Honey", role: "adjustable_fermentable" }], nutrients: { enabled: true, yeastBrand: "Lalvin", yeastStrain: "71B", nitrogenRequirement: "Medium", schedule: "tosna", numberOfAdditions: 4, goFermType: "Go-Ferm" }, stabilizers: { enabled: false }, allowWaterFill: true });
  if (built.status !== "recipe") throw Error("Invalid fixture");
  const handoff = resolveChatDraftHandoff({ id: identity.draftId, revision: 1, savedRecipeId: 42, recipeData: built.recipeData, recipeDraftInput: { name: "Chat draft" } }, identity);
  const edited = openedRecipeDraft(handoff);
  edited.data.fg = "1.012";
  const key = chatDraftBuilderKey(identity);
  await store.writeDraft(ACCOUNT_A, key, edited);
  assert.equal((await store.readDraft(ACCOUNT_A, key))?.data.fg, "1.012");
  assert.equal(await store.readDraft(ACCOUNT_B, key), null);
  assert.equal(await store.readDraft(ACCOUNT_A, chatDraftBuilderKey({ ...identity, revision: 2 })), null);
  await assert.rejects(store.writeDraft(ACCOUNT_A, "chat-../../elsewhere", edited));
});
