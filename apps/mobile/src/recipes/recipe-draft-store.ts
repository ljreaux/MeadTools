import type { RecipeBuilderData } from "@meadtools/recipe-builder";
import { nutrientDataV2Schema, recipeDataV2Schema } from "@meadtools/schemas";

import {
  outboxAccountKey,
  type OutboxAccount
} from "../outbox/entry-outbox-record";
import type { OutboxFileSystem } from "../outbox/entry-outbox-store";

/** Whose drafts these are: an account, or whoever uses the device signed out. */
export type RecipeDraftOwner =
  OutboxAccount | { userId: null; apiOrigin: string };

/** The signed-out folder never matches an account's `user-<id>-…` folder. */
const ownerKey = (owner: RecipeDraftOwner) =>
  owner.userId === null
    ? outboxAccountKey({ userId: 0, apiOrigin: owner.apiOrigin }).replace(
        /^user-0-/,
        "guest-"
      )
    : outboxAccountKey({ userId: owner.userId, apiOrigin: owner.apiOrigin });

/** Unsaved changes to one saved recipe: the builder data and its details. */
export type RecipeEditDraft = {
  data: RecipeBuilderData;
  name: string;
  private: boolean;
  notify: boolean;
};

/** An opened recipe draft from MeadTools chat or MCP, as the builder shows it. */
export type RecipeDraftDetails = {
  name: string;
  warnings: string[];
  assumptions: string[];
  /** The draft's `advanced` flag, kept when it is saved, as on the web. */
  advanced?: boolean;
  /** Set when the draft is an unsaved copy of another brewer's public recipe. */
  copyOf?: { recipeId: number; author: string | null };
};

/** An opened recipe draft and the builder data with its edits. */
export type OpenedRecipeDraft = {
  details: RecipeDraftDetails;
  data: RecipeBuilderData;
};

/**
 * The unsaved recipe builder draft, kept on the device for one account,
 * unsaved changes to the account's saved recipes, one file per recipe, and
 * opened chat or MCP drafts, one file per draft link.
 */
export type RecipeDraftStore = {
  read(account: RecipeDraftOwner): Promise<RecipeBuilderData | null>;
  write(account: RecipeDraftOwner, data: RecipeBuilderData): Promise<void>;
  clear(account: RecipeDraftOwner): Promise<void>;
  readEdit(
    account: RecipeDraftOwner,
    recipeId: number
  ): Promise<RecipeEditDraft | null>;
  writeEdit(
    account: RecipeDraftOwner,
    recipeId: number,
    draft: RecipeEditDraft
  ): Promise<void>;
  clearEdit(account: RecipeDraftOwner, recipeId: number): Promise<void>;
  readDraft(
    account: RecipeDraftOwner,
    key: string
  ): Promise<OpenedRecipeDraft | null>;
  writeDraft(
    account: RecipeDraftOwner,
    key: string,
    draft: OpenedRecipeDraft
  ): Promise<void>;
  clearDraft(account: RecipeDraftOwner, key: string): Promise<void>;
};

const VERSION = 1;
const draftPath = (account: RecipeDraftOwner) => [
  `v${VERSION}`,
  ownerKey(account),
  "builder.json"
];
const tempPath = (account: RecipeDraftOwner) => [
  `v${VERSION}`,
  ownerKey(account),
  "builder.json.tmp"
];
const editPath = (account: RecipeDraftOwner, recipeId: number) => [
  `v${VERSION}`,
  ownerKey(account),
  `recipe-${recipeId}.json`
];
const editTempPath = (account: RecipeDraftOwner, recipeId: number) => [
  `v${VERSION}`,
  ownerKey(account),
  `recipe-${recipeId}.json.tmp`
];
/** Draft keys come from `recipeDraftKey`; anything else is refused. */
const DRAFT_KEY =
  /^(?:(?:mcp|link)-[A-Za-z0-9-]{1,64}|chat-[0-9a-fA-F-]{36}-[1-9][0-9]{0,15}|copy-[1-9][0-9]{0,15})$/;
const openedDraftPath = (account: RecipeDraftOwner, key: string) => {
  if (!DRAFT_KEY.test(key)) throw new Error("Invalid recipe draft key");
  return [`v${VERSION}`, ownerKey(account), `draft-${key}.json`];
};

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
export function createRecipeDraftStore(
  fileSystem: OutboxFileSystem
): RecipeDraftStore {
  const readFile = async (path: string[]) => {
    const text = await fileSystem.read(path);
    if (text === null) return null;
    try {
      const parsed = JSON.parse(text) as { version?: unknown };
      return parsed.version === VERSION
        ? (parsed as Record<string, unknown>)
        : null;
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
      await fileSystem.write(
        tempPath(account),
        JSON.stringify({ version: VERSION, data })
      );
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
      if (
        !data ||
        typeof name !== "string" ||
        typeof isPrivate !== "boolean" ||
        typeof notify !== "boolean"
      ) {
        return null;
      }
      return { data, name, private: isPrivate, notify };
    },

    async writeEdit(account, recipeId, draft) {
      await fileSystem.write(
        editTempPath(account, recipeId),
        JSON.stringify({ version: VERSION, ...draft })
      );
      await fileSystem.move(
        editTempPath(account, recipeId),
        editPath(account, recipeId)
      );
    },

    async clearEdit(account, recipeId) {
      await fileSystem.remove(editPath(account, recipeId));
    },

    async readDraft(account, key) {
      const file = await readFile(openedDraftPath(account, key));
      if (!file) return null;
      const data = parseData(file.data);
      const details = file.details as Partial<RecipeDraftDetails> | undefined;
      const strings = (value: unknown): value is string[] =>
        Array.isArray(value) && value.every((item) => typeof item === "string");
      if (
        !data ||
        !details ||
        typeof details.name !== "string" ||
        !strings(details.warnings) ||
        !strings(details.assumptions) ||
        (details.advanced !== undefined &&
          typeof details.advanced !== "boolean") ||
        (details.copyOf !== undefined && !copySource(details.copyOf))
      ) {
        return null;
      }
      return { details: details as RecipeDraftDetails, data };
    },

    async writeDraft(account, key, draft) {
      const [version, folder, name] = openedDraftPath(account, key);
      const temp = [version!, folder!, `${name}.tmp`];
      await fileSystem.write(
        temp,
        JSON.stringify({ version: VERSION, ...draft })
      );
      await fileSystem.move(temp, openedDraftPath(account, key));
    },

    async clearDraft(account, key) {
      await fileSystem.remove(openedDraftPath(account, key));
    }
  };
}

function copySource(
  value: unknown
): value is NonNullable<RecipeDraftDetails["copyOf"]> {
  if (!value || typeof value !== "object") return false;
  const { recipeId, author } = value as {
    recipeId?: unknown;
    author?: unknown;
  };
  return (
    Number.isSafeInteger(recipeId) &&
    (recipeId as number) > 0 &&
    (author === null || typeof author === "string")
  );
}
