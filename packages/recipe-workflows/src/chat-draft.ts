import { z } from "zod";
import { calculateRecipeDerivedApiResponse } from "@meadtools/core/derived";
import { recipeDerivedStateResponseBodySchema } from "@meadtools/api-contract/schemas";
import { findUnknownField, recipeDataV2Schema } from "@meadtools/schemas";
import { defaultRecipeDraftName } from "./build-recipe-draft";
import { draftHandoffSchema, type DraftHandoff } from "./draft-handoff";

export const chatDraftIdentitySchema = z.object({
  conversationId: z.string().uuid(),
  draftId: z.string().uuid(),
  revision: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER)
});
export type ChatDraftIdentity = z.infer<typeof chatDraftIdentitySchema>;
export type ChatDraftSnapshot = {
  id: string; revision: number; recipeData: unknown; recipeDraftInput: unknown;
  savedRecipeId: number | null;
};

const metadataSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  style: z.string().trim().max(240).optional(),
  assumptions: z.array(z.string().trim().min(1).max(240)).max(10).optional()
});

/** Only persisted, validated recipe data can become a builder handoff. */
export function inspectChatDraft(snapshot: Pick<ChatDraftSnapshot, "recipeData" | "recipeDraftInput">):
  | { status: "planning" }
  | { status: "invalid" }
  | { status: "ready"; handoff: DraftHandoff } {
  if (snapshot.recipeData === null || snapshot.recipeData === undefined) return { status: "planning" };
  try {
    const data = recipeDataV2Schema.parse(snapshot.recipeData);
    if (findUnknownField(snapshot.recipeData, data) !== undefined) return { status: "invalid" };
    recipeDerivedStateResponseBodySchema.parse(calculateRecipeDerivedApiResponse(data));
    const meta = metadataSchema.safeParse(snapshot.recipeDraftInput);
    const handoff = draftHandoffSchema.parse({
      version: 1,
      name: defaultRecipeDraftName({ recipeData: data, recipeDraftInput: meta.success ? meta.data : undefined }),
      recipeData: data,
      // Stored chat snapshots do not retain tool-result warnings. Do not
      // fabricate them by rebuilding a potentially different formulation.
      warnings: [], assumptions: meta.success ? meta.data.assumptions ?? [] : []
    });
    return { status: "ready", handoff };
  } catch { return { status: "invalid" }; }
}

export class ChatDraftUnavailableError extends Error {
  constructor() { super("Chat draft is unavailable or has changed."); this.name = "ChatDraftUnavailableError"; }
}

/** Never silently open a different revision after the brewer taps a draft. */
export function resolveChatDraftHandoff(snapshot: ChatDraftSnapshot | null, identity: ChatDraftIdentity): DraftHandoff {
  const expected = chatDraftIdentitySchema.parse(identity);
  if (!snapshot || snapshot.id !== expected.draftId || snapshot.revision !== expected.revision) throw new ChatDraftUnavailableError();
  const inspected = inspectChatDraft(snapshot);
  if (inspected.status !== "ready") throw new Error("Chat draft has no valid recipe data.");
  return inspected.handoff;
}

/** Each account's local edits belong to one immutable draft revision. */
export function chatDraftBuilderKey(identity: ChatDraftIdentity) {
  const parsed = chatDraftIdentitySchema.parse(identity);
  return `chat-${parsed.draftId}-${parsed.revision}`;
}
