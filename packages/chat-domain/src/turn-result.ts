import { z } from "zod";
import type { BrewActionProposal } from "@meadtools/brew-domain/action-proposal";
import { brewActionProposalSchema } from "./brew-action";
import { CHAT_THREAD_ASSISTANT_RESERVATION_BYTES } from "./limits";
import { chatPhotoCheckSchema } from "./photo";

export const chatTurnUsageSchema = z.object({
  provider: z.string(),
  model: z.string(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  totalTokens: z.number(),
  cachedInputTokens: z.number(),
  requestIds: z.array(z.string()),
  toolCalls: z.number(),
  latencyMs: z.number()
});

/**
 * What the server sends once a turn is finished, as the `recipe.turn` event.
 * The server, the website and Mobile all use this definition, so a new part of
 * a reply is added here first.
 */
export const chatTurnResultSchema = z.object({
  answer: z.string().max(CHAT_THREAD_ASSISTANT_RESERVATION_BYTES),
  conversationTitle: z.string().max(160).optional(),
  toolResults: z
    .array(z.object({ toolName: z.string(), result: z.unknown() }))
    .default([]),
  /** Numbers read from this turn's photo, for the brewer to check. */
  photoChecks: z.array(chatPhotoCheckSchema).default([]).catch([]),
  /** A partial recipe plan; `@meadtools/recipe-workflows` owns its shape. */
  recipeDraftInput: z.unknown().optional(),
  /** The brewer explicitly discarded the active draft for this conversation. */
  clearRecipeDraft: z.boolean().optional(),
  /** Informational, so a mismatch here must never cost the brewer the answer. */
  usage: chatTurnUsageSchema.optional().catch(undefined)
});

/** A finished turn as the server builds it. */
export type ChatTurnResultInput = z.input<typeof chatTurnResultSchema>;
/** A finished turn as a client reads it. */
export type ChatTurnResult = z.output<typeof chatTurnResultSchema>;

const preparedBrewActionSchema = z.object({
  status: z.literal("ok"),
  result: brewActionProposalSchema
});

/**
 * The brew entry the assistant drafted in this turn, if any. It is only a
 * proposal: a client shows it and saves it when the brewer confirms.
 */
export function brewActionFromTurn(
  result: Pick<ChatTurnResult, "toolResults">
): BrewActionProposal | undefined {
  for (const { toolName, result: execution } of [
    ...result.toolResults
  ].reverse()) {
    if (toolName !== "prepare_brew_action") continue;
    const parsed = preparedBrewActionSchema.safeParse(execution);
    if (parsed.success) return parsed.data.result;
  }
  return undefined;
}
