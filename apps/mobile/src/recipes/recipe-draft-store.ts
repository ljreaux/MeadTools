import type { RecipeBuilderData } from "@meadtools/recipe-builder";
import { nutrientDataV2Schema, recipeDataV2Schema } from "@meadtools/schemas";

import { outboxAccountKey, type OutboxAccount } from "../outbox/entry-outbox-record";
import type { OutboxFileSystem } from "../outbox/entry-outbox-store";

/** The unsaved recipe builder draft, kept on the device for one account. */
export type RecipeDraftStore = {
  read(account: OutboxAccount): Promise<RecipeBuilderData | null>;
  write(account: OutboxAccount, data: RecipeBuilderData): Promise<void>;
  clear(account: OutboxAccount): Promise<void>;
};

const VERSION = 1;
const draftPath = (account: OutboxAccount) => [`v${VERSION}`, outboxAccountKey(account), "builder.json"];
const tempPath = (account: OutboxAccount) => [`v${VERSION}`, outboxAccountKey(account), "builder.json.tmp"];

/** The draft fields, checked like stored recipe data; nutrients are required. */
const draftSchema = recipeDataV2Schema
  .omit({ version: true, flags: true })
  .extend({ nutrients: nutrientDataV2Schema });

/**
 * Keeps one builder draft per account as a JSON file, like the web builder's
 * local draft. A write goes to a temporary file that is renamed over the
 * draft, so a crash never leaves half a draft. A draft that no longer matches
 * the recipe schema (for example after an app update) reads as missing, and
 * the builder starts fresh. Another account's draft is never read.
 */
export function createRecipeDraftStore(fileSystem: OutboxFileSystem): RecipeDraftStore {
  return {
    async read(account) {
      const text = await fileSystem.read(draftPath(account));
      if (text === null) return null;
      try {
        const parsed = JSON.parse(text) as { version?: unknown; data?: unknown };
        if (parsed.version !== VERSION) return null;
        const data = draftSchema.safeParse(parsed.data);
        return data.success ? (data.data as RecipeBuilderData) : null;
      } catch {
        return null;
      }
    },

    async write(account, data) {
      await fileSystem.write(tempPath(account), JSON.stringify({ version: VERSION, data }));
      await fileSystem.move(tempPath(account), draftPath(account));
    },

    async clear(account) {
      await fileSystem.remove(draftPath(account));
    }
  };
}
