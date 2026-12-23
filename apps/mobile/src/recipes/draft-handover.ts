import type { RecipeBuilderData } from "@meadtools/recipe-builder";

import type {
  OpenedRecipeDraft,
  RecipeDraftOwner,
  RecipeDraftStore
} from "./recipe-draft-store";

/** The builder's new recipe after signing in with a signed-out draft kept. */
export type NewRecipeDraft =
  | { kind: "ready"; data: RecipeBuilderData | null }
  /** Both are real recipes, so the brewer picks; until then both stay kept. */
  | { kind: "choose"; guest: RecipeBuilderData; account: RecipeBuilderData };

/** The parts a brewer fills in, without the ids each new recipe gets. */
function content(data: RecipeBuilderData) {
  const text = (value: string) => value.trim();
  return {
    ingredients: data.ingredients.map(({ name, secondary, amounts, brix }) => ({
      name,
      secondary,
      brix: Number(brix),
      weight: Number(amounts.weight.value),
      volume: Number(amounts.volume.value)
    })),
    additives: data.additives.filter(
      ({ name, amount }) => text(name) || Number(amount)
    ).length,
    notes: [...data.notes.primary, ...data.notes.secondary].filter((note) =>
      note.content.some(text)
    ).length,
    stabilizers: data.stabilizers.adding
  };
}

/** Whether a draft is still the builder's starting recipe (`blank`). */
export function isBlankDraft(
  data: RecipeBuilderData,
  blank: RecipeBuilderData
) {
  return JSON.stringify(content(data)) === JSON.stringify(content(blank));
}

/**
 * Reads an account's new recipe, taking over the one made on the device while
 * signed out. The signed-out draft moves to the account unless the account
 * already has a recipe of its own here. It is removed only after the account's
 * copy is written, so a crash can't lose it.
 */
export async function readNewRecipeDraft(
  store: RecipeDraftStore,
  account: RecipeDraftOwner,
  blank: RecipeBuilderData
): Promise<NewRecipeDraft> {
  const own = await store.read(account).catch(() => null);
  if (account.userId === null) return { kind: "ready", data: own };
  const guestOwner: RecipeDraftOwner = {
    userId: null,
    apiOrigin: account.apiOrigin
  };
  const guest = await store.read(guestOwner).catch(() => null);
  if (!guest || isBlankDraft(guest, blank)) return { kind: "ready", data: own };
  if (own && !isBlankDraft(own, blank))
    return { kind: "choose", guest, account: own };
  await keepNewRecipeDraft(store, account, guest);
  return { kind: "ready", data: guest };
}

/** Keeps `data` as the account's new recipe and forgets the signed-out one. */
export async function keepNewRecipeDraft(
  store: RecipeDraftStore,
  account: RecipeDraftOwner,
  data: RecipeBuilderData
) {
  await store.write(account, data);
  await store.clear({ userId: null, apiOrigin: account.apiOrigin });
}

/** The kept edits of a draft link, including ones made while signed out. */
export async function readKeptDraft(
  store: RecipeDraftStore,
  account: RecipeDraftOwner,
  key: string
): Promise<OpenedRecipeDraft | null> {
  const own = await store.readDraft(account, key).catch(() => null);
  return own ?? (await takeOverDraft(store, account, key));
}

/** Moves a draft link's signed-out edits to the account, over any it kept. */
export async function takeOverDraft(
  store: RecipeDraftStore,
  account: RecipeDraftOwner,
  key: string
): Promise<OpenedRecipeDraft | null> {
  if (account.userId === null) return null;
  const guestOwner: RecipeDraftOwner = {
    userId: null,
    apiOrigin: account.apiOrigin
  };
  const guest = await store.readDraft(guestOwner, key).catch(() => null);
  if (!guest) return null;
  try {
    await store.writeDraft(account, key, guest);
    await store.clearDraft(guestOwner, key);
  } catch {
    // Kept signed out for the next time; the builder still opens it now.
  }
  return guest;
}
