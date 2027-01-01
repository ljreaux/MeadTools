import assert from "node:assert/strict";
import test from "node:test";

import {
  applyRecipeBuilderAction,
  createRecipeBuilderState,
  selectRecipeBuilderView,
  type RecipeBuilderDeps
} from "@meadtools/recipe-builder";

import {
  isBlankDraft,
  keepNewRecipeDraft,
  readKeptDraft,
  readNewRecipeDraft
} from "../src/recipes/draft-handover";
import { createRecipeDraftStore } from "../src/recipes/recipe-draft-store";
import {
  ACCOUNT_A,
  ACCOUNT_B,
  createMemoryFileSystem,
  uuidSequence
} from "./support/outbox-fakes";

const deps: RecipeBuilderDeps = { createLineId: uuidSequence() };
const GUEST = { userId: null, apiOrigin: ACCOUNT_A.apiOrigin };

function recipe(honey?: string) {
  let state = createRecipeBuilderState(deps);
  if (honey) {
    const line = state.ingredients[1]!;
    state = applyRecipeBuilderAction(
      state,
      { type: "ingredient/setWeightValue", lineId: line.lineId, value: honey },
      deps
    );
  }
  return selectRecipeBuilderView(state).data;
}
const setup = () => {
  const memory = createMemoryFileSystem();
  return { ...memory, store: createRecipeDraftStore(memory.fileSystem) };
};

test("a new builder is blank whatever its line ids; an edited one is not", () => {
  assert.equal(isBlankDraft(recipe(), recipe()), true);
  assert.equal(isBlankDraft(recipe("3"), recipe()), false);
});

test("the signed-out recipe moves to the first account that signs in", async () => {
  const { store, files } = setup();
  const guest = recipe("3");
  await store.write(GUEST, guest);
  await store.write(ACCOUNT_A, recipe());

  assert.deepEqual(await readNewRecipeDraft(store, ACCOUNT_A, recipe()), {
    kind: "ready",
    data: guest
  });
  assert.deepEqual(await store.read(ACCOUNT_A), guest);
  assert.equal(await store.read(GUEST), null);
  assert.equal(await store.read(ACCOUNT_B), null);
  assert.equal(files.size, 1);
});

test("a blank signed-out recipe leaves the account's own alone", async () => {
  const { store } = setup();
  const own = recipe("5");
  await store.write(GUEST, recipe());
  await store.write(ACCOUNT_A, own);
  assert.deepEqual(await readNewRecipeDraft(store, ACCOUNT_A, recipe()), {
    kind: "ready",
    data: own
  });
});

test("two real recipes both stay until the brewer picks one", async () => {
  const { store } = setup();
  const guest = recipe("3");
  const own = recipe("5");
  await store.write(GUEST, guest);
  await store.write(ACCOUNT_A, own);

  assert.deepEqual(await readNewRecipeDraft(store, ACCOUNT_A, recipe()), {
    kind: "choose",
    guest,
    account: own
  });
  assert.deepEqual(await store.read(GUEST), guest);
  assert.deepEqual(await store.read(ACCOUNT_A), own);

  await keepNewRecipeDraft(store, ACCOUNT_A, guest);
  assert.deepEqual(await readNewRecipeDraft(store, ACCOUNT_A, recipe()), {
    kind: "ready",
    data: guest
  });
});

test("a draft link's signed-out edits open for the account", async () => {
  const { store } = setup();
  const draft = {
    details: { name: "Cyser", warnings: [], assumptions: [] },
    data: recipe("3")
  };
  await store.writeDraft(GUEST, "copy-12", draft);
  assert.deepEqual(await readKeptDraft(store, ACCOUNT_A, "copy-12"), draft);
  assert.deepEqual(await store.readDraft(ACCOUNT_A, "copy-12"), draft);
  assert.equal(await store.readDraft(GUEST, "copy-12"), null);
});
