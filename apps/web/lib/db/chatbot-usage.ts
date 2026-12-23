import { Prisma } from "@prisma/client";
import {
  calculateProviderCostPicousd,
  type ModelTokenPricing,
  type TokenUsage,
} from "@meadtools/credit-accounting";
import { modelTokenPricing } from "@/lib/db/credit-pricing";
import prisma from "@/lib/prisma";
import type { ChatTurnUsage } from "@/lib/ai/chat-service";

/**
 * Stores an audit record before the provider call. Credits, rather than an
 * arbitrary request quota, control a user's ordinary chatbot access.
 */
export async function recordChatbotUsageStart(options: {
  requestId: string;
  userId: number;
  environment: string;
  model: string;
}): Promise<void> {
  await prisma.chatbot_usage_events.create({
    data: {
      request_id: options.requestId,
      user_id: options.userId,
      environment: options.environment,
      model: options.model,
      status: "reserved",
    },
  });
}

/**
 * Checkpoint known provider usage while a turn is still running. A later tool
 * or provider failure must not turn an already-completed model response into
 * an untracked, free reservation reversal.
 */
export async function recordChatbotUsageProgress(options: {
  requestId: string;
  usage: ChatTurnUsage;
}): Promise<void> {
  const updated = await prisma.chatbot_usage_events.updateMany({
    where: { request_id: options.requestId, status: "reserved" },
    data: usageFields(options.usage),
  });
  if (updated.count !== 1) {
    throw new Error("The pending chatbot usage event is unavailable.");
  }
}

/**
 * Atomically records every provider dispatch before it happens. If a later
 * completion cannot checkpoint its usage, the attempt count preserves the
 * reservation instead of settling only earlier work or reversing as zero work.
 */
export async function recordChatbotProviderAttempt(options: {
  requestId: string;
}): Promise<void> {
  const updated = await prisma.chatbot_usage_events.updateMany({
    where: { request_id: options.requestId, status: "reserved" },
    data: { provider_attempt_count: { increment: 1 } },
  });
  if (updated.count !== 1) {
    throw new Error("The pending chatbot usage event is unavailable.");
  }
}

/**
 * Checkpoints the turn's one photo read. It is kept apart from the chat totals,
 * which every later model call rewrites. The caller records the provider
 * attempt first, exactly as for a chat call.
 */
export async function recordChatbotPhotoUsage(options: {
  requestId: string;
  model: string;
  pricingVersionId: string;
  providerRequestId: string;
  usage: TokenUsage;
}): Promise<void> {
  const updated = await prisma.chatbot_usage_events.updateMany({
    // Never overwrite a read that has already been paid for.
    where: {
      request_id: options.requestId,
      status: "reserved",
      photo_pricing_version_id: null,
    },
    data: {
      photo_model: options.model,
      photo_pricing_version_id: options.pricingVersionId,
      photo_request_id: options.providerRequestId,
      photo_input_tokens: options.usage.inputTokens,
      photo_cached_input_tokens: options.usage.cachedInputTokens,
      photo_output_tokens: options.usage.outputTokens,
    },
  });
  if (updated.count !== 1) {
    throw new Error("The pending chatbot usage event is unavailable.");
  }
}

export type ChatbotPhotoUsage = {
  usage: TokenUsage;
  pricing: ModelTokenPricing;
  pricingVersionId: string;
};

/**
 * A ledger entry links to one price version, the chat model's. This records
 * the photo's share so the immutable charge can still be explained.
 */
export function photoSettlementMetadata(photo: ChatbotPhotoUsage) {
  return {
    photo: {
      pricingVersionId: photo.pricingVersionId,
      providerCostPicousd: calculateProviderCostPicousd(
        photo.usage,
        photo.pricing,
      ).toString(),
    },
  };
}

export type ChatbotUsageCheckpoint = {
  /** Chat model usage only. */
  usage: ChatTurnUsage;
  photo?: ChatbotPhotoUsage;
  providerAttemptCount: number;
  /** Includes the photo read. */
  checkpointedProviderCallCount: number;
};

/** Returns the durable usage and dispatch state for a reserved or failed turn. */
export async function getChatbotUsageCheckpoint(
  requestId: string,
): Promise<ChatbotUsageCheckpoint | undefined> {
  const event = await prisma.chatbot_usage_events.findUnique({
    where: { request_id: requestId },
    select: {
      status: true,
      model: true,
      provider_calls: true,
      input_tokens: true,
      cached_input_tokens: true,
      output_tokens: true,
      total_tokens: true,
      provider_request_ids: true,
      provider_attempt_count: true,
      photo_input_tokens: true,
      photo_cached_input_tokens: true,
      photo_output_tokens: true,
      photo_pricing_version: true,
    },
  });
  if (!event) return undefined;
  const photoPricing = event.photo_pricing_version;
  return {
    providerAttemptCount: event.provider_attempt_count,
    checkpointedProviderCallCount: event.provider_calls + (photoPricing ? 1 : 0),
    ...(photoPricing
      ? {
          photo: {
            pricingVersionId: photoPricing.id,
            pricing: modelTokenPricing(photoPricing),
            usage: {
              inputTokens: event.photo_input_tokens,
              cachedInputTokens: event.photo_cached_input_tokens,
              outputTokens: event.photo_output_tokens,
            },
          },
        }
      : {}),
    usage: {
      provider: "openai",
      model: event.model,
      inputTokens: event.input_tokens,
      cachedInputTokens: event.cached_input_tokens,
      outputTokens: event.output_tokens,
      totalTokens: event.total_tokens,
      requestIds: event.provider_request_ids,
      toolCalls: 0,
      latencyMs: 0,
    },
  };
}

export async function completeChatbotUsage(options: {
  requestId: string;
  userId: number;
  usage: ChatTurnUsage;
  status: "completed" | "failed";
  windowAt?: Date;
}): Promise<string | undefined> {
  const now = options.windowAt ?? new Date();
  const hourStart = startOfUtcHour(now);
  const dayStart = startOfUtcDay(now);
  const providerCalls = options.usage.requestIds.length;
  const totalTokens = normalizedTotalTokens(options.usage);

  // The event keeps chat and photo usage apart. The windows below count both.
  return prisma.$transaction(async (tx) => {
    const usageRows = await tx.$queryRaw<
      Array<{
        id: string;
        photo_calls: number;
        photo_input_tokens: number;
        photo_cached_input_tokens: number;
        photo_output_tokens: number;
      }>
    >(Prisma.sql`
      UPDATE "chatbot_usage_events"
      SET
        "status" = ${options.status},
        "model" = ${options.usage.model},
        "provider_calls" = ${providerCalls},
        "input_tokens" = ${options.usage.inputTokens},
        "cached_input_tokens" = ${options.usage.cachedInputTokens},
        "output_tokens" = ${options.usage.outputTokens},
        "total_tokens" = ${totalTokens},
        "provider_request_ids" = ${providerRequestIds(options.usage)},
        "completed_at" = NOW()
      WHERE "request_id" = ${options.requestId}::uuid
        AND "status" = 'reserved'
      RETURNING "id",
        ("photo_pricing_version_id" IS NOT NULL)::int AS "photo_calls",
        "photo_input_tokens", "photo_cached_input_tokens", "photo_output_tokens"
    `);

    // Completion is intentionally idempotent. A retry after a transient
    // downstream failure must not double-count the same provider turn in the
    // hourly/daily audit windows.
    if (usageRows.length === 0) {
      const existing = await tx.chatbot_usage_events.findUnique({
        where: { request_id: options.requestId },
        select: { id: true },
      });
      return existing?.id;
    }

    const event = usageRows[0]!;
    const windowUsage = {
      calls: providerCalls + event.photo_calls,
      input: options.usage.inputTokens + event.photo_input_tokens,
      cached: options.usage.cachedInputTokens + event.photo_cached_input_tokens,
      output: options.usage.outputTokens + event.photo_output_tokens,
      total: totalTokens + event.photo_input_tokens + event.photo_output_tokens,
    };

    for (const window of [
      { window: "hour" as const, windowStart: hourStart },
      { window: "day" as const, windowStart: dayStart },
    ]) {
      await tx.$executeRaw(Prisma.sql`
        INSERT INTO "chatbot_usage_windows" (
          "user_id", "window", "window_start", "request_count",
          "provider_calls", "input_tokens", "cached_input_tokens",
          "output_tokens", "total_tokens"
        ) VALUES (
          ${options.userId}, ${window.window}, ${window.windowStart}, 1,
          ${windowUsage.calls}, ${windowUsage.input},
          ${windowUsage.cached}, ${windowUsage.output},
          ${windowUsage.total}
        )
        ON CONFLICT ("user_id", "window", "window_start") DO UPDATE
        SET
          "request_count" = "chatbot_usage_windows"."request_count" + 1,
          "provider_calls" = "chatbot_usage_windows"."provider_calls" + ${windowUsage.calls},
          "input_tokens" = "chatbot_usage_windows"."input_tokens" + ${windowUsage.input},
          "cached_input_tokens" = "chatbot_usage_windows"."cached_input_tokens" + ${windowUsage.cached},
          "output_tokens" = "chatbot_usage_windows"."output_tokens" + ${windowUsage.output},
          "total_tokens" = "chatbot_usage_windows"."total_tokens" + ${windowUsage.total},
          "updated_at" = NOW()
      `);
    }

    return event.id;
  });
}

function usageFields(usage: ChatTurnUsage) {
  return {
    model: usage.model,
    provider_calls: usage.requestIds.length,
    input_tokens: usage.inputTokens,
    cached_input_tokens: usage.cachedInputTokens,
    output_tokens: usage.outputTokens,
    total_tokens: normalizedTotalTokens(usage),
    provider_request_ids: usage.requestIds,
  };
}

function providerRequestIds(usage: ChatTurnUsage) {
  return usage.requestIds.length > 0
    ? Prisma.sql`ARRAY[${Prisma.join(usage.requestIds)}]::TEXT[]`
    : Prisma.sql`ARRAY[]::TEXT[]`;
}

function normalizedTotalTokens(usage: ChatTurnUsage): number {
  return usage.totalTokens > 0
    ? usage.totalTokens
    : usage.inputTokens + usage.outputTokens;
}

function startOfUtcHour(value: Date): Date {
  const result = new Date(value);
  result.setUTCMinutes(0, 0, 0);
  return result;
}

function startOfUtcDay(value: Date): Date {
  const result = new Date(value);
  result.setUTCHours(0, 0, 0, 0);
  return result;
}
