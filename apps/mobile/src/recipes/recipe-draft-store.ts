import type { RecipeBuilderData } from "@meadtools/recipe-builder";
import { nutrientDataV2Schema, recipeDataV2Schema } from "@meadtools/schemas";

import { outboxAccountKey, type OutboxAccount } from "../outbox/entry-outbox-record";
import type { OutboxFileSystem } from "../outbox/entry-outbox-store";

/** Unsaved changes to one saved recipe: the builder data and its details. */
export type RecipeEditDraft = {
  data: RecipeBuilderData;
  name: string;
  private: boolean;
  notify: boolean;
};

/**
 * The unsaved recipe builder draft, kept on the device for one account, and
 * unsaved changes to the account's saved recipes, one file per recipe.
 */
export type RecipeDraftStore = {
  read(account: OutboxAccount): Promise<RecipeBuilderData | null>;
  write(account: OutboxAccount, data: RecipeBuilderData): Promise<void>;
  clear(account: OutboxAccount): Promise<void>;
  readEdit(account: OutboxAccount, recipeId: number): Promise<RecipeEditDraft | null>;
  writeEdit(account: OutboxAccount, recipeId: number, draft: RecipeEditDraft): Promise<void>;
  clearEdit(account: OutboxAccount, recipeId: number): Promise<void>;
};

const VERSION = 1;
const draftPath = (account: OutboxAccount) => [`v${VERSION}`, outboxAccountKey(account), "builder.json"];
const tempPath = (account: OutboxAccount) => [`v${VERSION}`, outboxAccountKey(account), "builder.json.tmp"];
const editPath = (account: OutboxAccount, recipeId: number) =>
  [`v${VERSION}`, outboxAccountKey(account), `recipe-${recipeId}.json`];
const editTempPath = (account: OutboxAccount, recipeId: number) =>
  [`v${VERSION}`, outboxAccountKey(account), `recipe-${recipeId}.json.tmp`];

/** The draft fields, checked like stored recipe data; nutrients are required. */
const draftSchema = recipeDataV2Schema
  .omit({ version: true, flags: true })
  .extend({ nutrients: nutrientDataV2Schema });

/**
 * Keeps one builder draft per account as a JSON file, like the web builder's
 * local draft. A write goes to a temporary file that is renamed over the
 * draft, so a crash never leaves half a draft. A draft that no longer matches
 * the recipe schema (for example after an app update) reads as missing, and
 * the builder starts fresh. Another account's draft is never read. Edit
 * drafts work the same way, one per saved recipe.
 */
export function createRecipeDraftStore(fileSystem: OutboxFileSystem): RecipeDraftStore {
  const readFile = async (path: string[]) => {
    const text = await fileSystem.read(path);
    if (text === null) return null;
    try {
      const parsed = JSON.parse(text) as { version?: unknown };
      return parsed.version === VERSION ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  };
  const parseData = (value: unknown) => {
    const data = draftSchema.safeParse(value);
    return data.success ? (data.data as RecipeBuilderData) : null;
  };

  return {
    async read(account) {
      const file = await readFile(draftPath(account));
      return file ? parseData(file.data) : null;
    },

    async write(account, data) {
      await fileSystem.write(tempPath(account), JSON.stringify({ version: VERSION, data }));
      await fileSystem.move(tempPath(account), draftPath(account));
    },

    async clear(account) {
      await fileSystem.remove(draftPath(account));
    },

    async readEdit(account, recipeId) {
      const file = await readFile(editPath(account, recipeId));
      if (!file) return null;
      const data = parseData(file.data);
      const { name, private: isPrivate, notify } = file;
      if (!data || typeof name !== "string" || typeof isPrivate !== "boolean" || typeof notify !== "boolean") {
        return null;
      }
      return { data, name, private: isPrivate, notify };
    },

    async writeEdit(account, recipeId, draft) {
      await fileSystem.write(editTempPath(account, recipeId), JSON.stringify({ version: VERSION, ...draft }));
      await fileSystem.move(editTempPath(account, recipeId), editPath(account, recipeId));
    },

    async clearEdit(account, recipeId) {
      await fileSystem.remove(editPath(account, recipeId));
    }
  };
}
