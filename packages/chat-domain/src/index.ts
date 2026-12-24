import { z } from "zod";
import {
  calculateCreditCharge,
  calculateProviderCostPicousd,
  quoteTurnCredits,
  type CreditFeePolicy,
  type CreditQuote,
  type ModelTokenPricing,
  type TokenUsage
} from "@meadtools/credit-accounting";
import { CHAT_THREAD_ASSISTANT_RESERVATION_BYTES } from "./limits";

export const CHAT_THREAD_RETENTION_DAYS = 90;
export const CHAT_THREAD_MAX_MESSAGES = 500;
export const CHAT_THREAD_MAX_CONTENT_BYTES = 1_048_576;
export const CHAT_PROVIDER_HISTORY_MESSAGES = 32;
/** Covers the compact title request's bounded prompt and 32-token completion. */
export const CHAT_TITLE_RESERVATION_TOKENS = 2_000;
/**
 * A small up-front authorization keeps chat approachable while the immutable
 * ledger settles measured provider usage afterward. A bounded overage can put
 * the account below zero, which blocks the next provider turn until top-up.
 */
export const CHAT_TURN_PREAUTHORIZATION_CREDITS = 80;
/** A 1.5× warning band gives brewers time to top up before chat is blocked. */
export const CHAT_TURN_CREDIT_WARNING_CREDITS = Math.floor(
  CHAT_TURN_PREAUTHORIZATION_CREDITS * 1.5
);

export const chatConversationStateSchema = z.enum(["active", "archived"]);
export const chatMessageRoleSchema = z.enum(["user", "assistant"]);
export const chatMessageStatusSchema = z.enum([
  "pending",
  "complete",
  "failed",
  "cancelled"
]);
export const chatContextKindSchema = z.enum(["recipe", "brew"]);

export const chatCitationSchema = z
  .object({
    title: z.string().trim().min(1).max(240),
    url: z.string().url().max(2_000)
  })
  .strict();

export const chatContextReferenceSchema = z
  .object({
    kind: chatContextKindSchema,
    recordId: z.string().trim().min(1).max(64),
    label: z.string().trim().min(1).max(240)
  })
  .strict();

export type ChatConversationState = z.infer<typeof chatConversationStateSchema>;
export type ChatMessageRole = z.infer<typeof chatMessageRoleSchema>;
export type ChatMessageStatus = z.infer<typeof chatMessageStatusSchema>;
export type ChatCitation = z.infer<typeof chatCitationSchema>;
export type ChatContextReference = z.infer<typeof chatContextReferenceSchema>;

/** Creates a stable local title without spending a provider call. */
export function conversationTitleFromMessage(message: string): string {
  const normalized = message.trim().replace(/\s+/g, " ");
  if (normalized.length <= 80) return normalized || "New chat";
  return `${normalized.slice(0, 77).trimEnd()}…`;
}

/** Detects provider thinking/instruction text that should never be user-facing. */
export function isUnusableConversationTitle(title: string): boolean {
  const normalized = title.trim().replace(/\s+/g, " ");
  return /\b(we need to|create a concise title|title for (?:this|the) (?:meadtools )?chat|the user (?:says|asked|wants)|need to create)\b/i.test(
    normalized
  );
}

export function conversationExpiresAt(lastActivityAt: Date): Date {
  const expiresAt = new Date(lastActivityAt);
  expiresAt.setUTCDate(expiresAt.getUTCDate() + CHAT_THREAD_RETENTION_DAYS);
  return expiresAt;
}

export function conversationIsAtCapacity(options: {
  messageCount: number;
  contentBytes: number;
}): boolean {
  return (
    options.messageCount >= CHAT_THREAD_MAX_MESSAGES ||
    options.contentBytes >= CHAT_THREAD_MAX_CONTENT_BYTES
  );
}

/**
 * Reserve for the worst bounded provider turn by pricing every remaining token
 * at the output rate. The customer hold is intentionally capped at a small,
 * fixed preauthorization; settlement records the exact measured charge and
 * can create a bounded negative balance when usage exceeds that hold.
 */
export function reserveCreditsForBoundedChatTurn(options: {
  maxProviderTokens: number;
  includesTitleGeneration: boolean;
  pricing: ModelTokenPricing;
  feePolicy: CreditFeePolicy;
}): CreditQuote {
  const titleTokens = options.includesTitleGeneration
    ? CHAT_TITLE_RESERVATION_TOKENS
    : 0;
  const maximumQuote = quoteTurnCredits({
    usage: {
      inputTokens: 0,
      cachedInputTokens: 0,
      outputTokens: options.maxProviderTokens + titleTokens
    },
    pricing: options.pricing,
    feePolicy: options.feePolicy
  });
  return {
    ...maximumQuote,
    chargedCredits: Math.min(
      maximumQuote.chargedCredits,
      CHAT_TURN_PREAUTHORIZATION_CREDITS
    )
  };
}

/**
 * Returns no charge when a turn stayed entirely deterministic. A photo is read
 * by a different model, so its tokens are priced separately. The costs are
 * added before markup, so a turn is rounded up and meets the minimum only once.
 */
export function quoteCreditsForChatUsage(options: {
  usage: TokenUsage;
  /** Every provider call in the turn, including the photo read. */
  providerCallCount: number;
  pricing: ModelTokenPricing;
  photo?: { usage: TokenUsage; pricing: ModelTokenPricing };
  feePolicy: CreditFeePolicy;
}): CreditQuote | undefined {
  if (
    !Number.isSafeInteger(options.providerCallCount) ||
    options.providerCallCount < 0
  ) {
    throw new RangeError(
      "Provider call count must be a non-negative safe integer."
    );
  }
  if (options.providerCallCount === 0) return undefined;
  const providerCostPicousd =
    calculateProviderCostPicousd(options.usage, options.pricing) +
    (options.photo
      ? calculateProviderCostPicousd(options.photo.usage, options.photo.pricing)
      : BigInt(0));
  return {
    providerCostPicousd,
    chargedCredits: calculateCreditCharge(
      providerCostPicousd,
      options.feePolicy
    )
  };
}

/** The only safe action for an interrupted provider-backed reservation. */
/**
 * The user message a brewer can resend in one tap: the latest user turn, when
 * it failed or was cancelled and nothing answered it. Older failed turns are
 * not offered, because resending them would append text out of context.
 * A retry must use a new client message ID; the server returns the existing
 * row for a repeated ID instead of running the turn again.
 */
export function latestRetryableUserMessageId(
  messages: ReadonlyArray<{
    id: string;
    role: ChatMessageRole;
    status?: ChatMessageStatus;
  }>
): string | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role === "assistant") {
      if (message.status === undefined || message.status === "complete")
        return undefined;
      continue;
    }
    return message.status === "failed" || message.status === "cancelled"
      ? message.id
      : undefined;
  }
  return undefined;
}

export type FailedProviderReservationAction = "settle" | "reverse" | "hold";

/**
 * A completed checkpoint is insufficient when a later provider dispatch did
 * not checkpoint. Preserve the hold until every durable dispatch is accounted
 * for or an operator can reconcile it.
 */
export function failedProviderReservationAction(options: {
  providerAttemptCount: number;
  checkpointedProviderCallCount: number;
  releaseUncheckpointedProviderAttempts?: boolean;
}): FailedProviderReservationAction {
  if (
    !Number.isSafeInteger(options.providerAttemptCount) ||
    options.providerAttemptCount < 0 ||
    !Number.isSafeInteger(options.checkpointedProviderCallCount) ||
    options.checkpointedProviderCallCount < 0
  ) {
    throw new RangeError(
      "Provider attempt and checkpoint counts must be non-negative safe integers."
    );
  }
  if (options.providerAttemptCount > options.checkpointedProviderCallCount) {
    if (options.releaseUncheckpointedProviderAttempts) {
      return options.checkpointedProviderCallCount > 0 ? "settle" : "reverse";
    }
    return "hold";
  }
  return options.checkpointedProviderCallCount > 0 ? "settle" : "reverse";
}

/** Transient answer previews are never durable messages or save authorization. */
export const chatAnswerEventSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("answer_delta"),
      delta: z.string().max(CHAT_THREAD_ASSISTANT_RESERVATION_BYTES)
    })
    .strict(),
  z.object({ type: z.literal("answer_reset") }).strict()
]);
export type ChatAnswerEvent = z.infer<typeof chatAnswerEventSchema>;

export type ChatProgress =
  | { phase: "checking" }
  | { phase: "working"; toolName: string }
  | { phase: "recovering" }
  | { phase: "writing" };

/** Progress for an in-flight request. A failed tool can be recovered by the
 * agent; only the request's terminal error should be shown as a failed chat. */
export function chatProgress(
  tools: ReadonlyArray<{ name: string; status: "running" | "ok" | "error" }>,
  hasAnswerPreview = false
): ChatProgress {
  const active = [...tools].reverse().find((tool) => tool.status === "running");
  if (active) return { phase: "working", toolName: active.name };
  if (hasAnswerPreview) return { phase: "writing" };
  if (tools.at(-1)?.status === "error") return { phase: "recovering" };
  return { phase: tools.length ? "writing" : "checking" };
}

/** Allowlisted display details, never raw tool arguments or exception text. */
export const chatToolProgressDetailSchema = z
  .object({
    cached: z.boolean().optional(),
    httpStatus: z.number().int().min(400).max(599).optional(),
    subject: z.string().max(120).optional(),
    count: z.number().int().min(0).max(100_000).optional(),
    issue: z
      .enum([
        "invalid_input",
        "missing_inputs",
        "volume_conflict",
        "calculation_failed",
        "not_found",
        "unavailable",
        "source_unavailable",
        "source_not_approved",
        "source_http_error",
        "lookup_failed"
      ])
      .optional(),
    missing: z
      .array(
        z.enum([
          "batch_size",
          "fermentation_gravity",
          "sweetness",
          "ingredients",
          "yeast",
          "nutrients",
          "ingredient_amount",
          "additive_amount"
        ])
      )
      .max(8)
      .optional()
  })
  .strict();
export type ChatToolProgressDetail = z.infer<
  typeof chatToolProgressDetailSchema
>;
export { describeChatToolProgress } from "./tool-progress";
export * from "./brew-action";
export { CHAT_THREAD_ASSISTANT_RESERVATION_BYTES };
export * from "./photo";
export * from "./turn-result";
