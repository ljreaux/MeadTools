import { z } from "zod";
import { chatPhotoUploadSchema } from "@meadtools/api-contract/chat";
import type { BrewActionProposal } from "@meadtools/brew-domain/action-proposal";
import { chatAnswerEventSchema, chatToolProgressDetailSchema } from "./index";
import type { ChatPhotoCheck } from "./photo";
import { brewActionFromTurn, chatTurnResultSchema } from "./turn-result";

/**
 * The native client sends only the newest message; the server loads owned
 * history. The text may be empty when there is a photo.
 */
export const chatTurnSubmissionSchema = z
  .object({
    conversationId: z.string().uuid(),
    clientMessageId: z.string().uuid(),
    message: z.string().trim().max(4_000),
    // Checked by size only: the server validates the encoding, and matching
    // megabytes of base64 against a pattern is slow on a phone.
    photo: chatPhotoUploadSchema
      .extend({ base64: z.string().min(4).max(4_194_304) })
      .optional()
  })
  .strict()
  .refine((turn) => turn.message.length > 0 || turn.photo !== undefined, {
    path: ["message"],
    message: "A message needs text or a photo."
  });
export type ChatTurnSubmission = z.infer<typeof chatTurnSubmissionSchema>;

const toolEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("tool_call"),
    toolName: z.string().max(160),
    detail: chatToolProgressDetailSchema.optional()
  }),
  z.object({
    type: z.literal("tool_result"),
    toolName: z.string().max(160),
    status: z.string().max(80),
    detail: chatToolProgressDetailSchema.optional()
  })
]);
const turnResultSchema = z.object({ result: chatTurnResultSchema });

export type NativeChatStreamEvent =
  | z.infer<typeof chatAnswerEventSchema>
  | z.infer<typeof toolEventSchema>
  | {
      type: "result";
      answer: string;
      photoChecks: ChatPhotoCheck[];
      brewAction?: BrewActionProposal;
    }
  | { type: "complete" };

export class ChatStreamError extends Error {
  constructor(readonly kind: "invalid" | "incomplete" | "remote") {
    super(`Chat stream ${kind}`);
    this.name = "ChatStreamError";
  }
}

/** Parse the existing AG-UI SSE wire format, exposing only approved chat events. */
export async function* readChatEventStream(
  chunks: AsyncIterable<Uint8Array>,
  expected: { threadId: string; runId: string }
): AsyncGenerator<NativeChatStreamEvent> {
  const decoder = new TextDecoder();
  let buffer = "",
    data: string[] = [],
    started = false,
    result = false,
    finished = false;
  let previewLength = 0;
  function event(): NativeChatStreamEvent | undefined {
    if (!data.length) return;
    const raw = data.join("\n");
    data = [];
    if (raw === "[DONE]") return;
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      throw new ChatStreamError("invalid");
    }
    if (!value || typeof value !== "object" || !("type" in value))
      throw new ChatStreamError("invalid");
    const chunk = value as Record<string, unknown>;
    if (
      chunk.type === "RUN_STARTED" ||
      chunk.type === "RUN_FINISHED" ||
      chunk.type === "RUN_ERROR"
    ) {
      if (
        chunk.threadId !== expected.threadId ||
        chunk.runId !== expected.runId
      )
        throw new ChatStreamError("invalid");
      if (chunk.type === "RUN_STARTED") {
        if (started) throw new ChatStreamError("invalid");
        started = true;
        return;
      }
      if (!started) throw new ChatStreamError("invalid");
      if (chunk.type === "RUN_ERROR") throw new ChatStreamError("remote");
      if (!result) throw new ChatStreamError("incomplete");
      finished = true;
      return { type: "complete" };
    }
    if (!started) throw new ChatStreamError("invalid");
    if (chunk.type !== "CUSTOM") return;
    if (chunk.name === "recipe.answer") {
      const parsed = chatAnswerEventSchema.safeParse(chunk.value);
      if (!parsed.success) throw new ChatStreamError("invalid");
      previewLength =
        parsed.data.type === "answer_reset"
          ? 0
          : previewLength + parsed.data.delta.length;
      if (previewLength > 65_536) throw new ChatStreamError("invalid");
      return parsed.data;
    }
    if (chunk.name === "recipe.tool") {
      const parsed = toolEventSchema.safeParse(chunk.value);
      if (!parsed.success) throw new ChatStreamError("invalid");
      return parsed.data;
    }
    if (chunk.name === "recipe.turn") {
      const parsed = turnResultSchema.safeParse(chunk.value);
      if (!parsed.success || result) throw new ChatStreamError("invalid");
      result = true;
      // Other tool results stay here; only a drafted brew entry is shown.
      const brewAction = brewActionFromTurn(parsed.data.result);
      return {
        type: "result",
        answer: parsed.data.result.answer,
        photoChecks: parsed.data.result.photoChecks,
        ...(brewAction ? { brewAction } : {})
      };
    }
  }
  for await (const bytes of chunks) {
    buffer += decoder.decode(bytes, { stream: true });
    if (buffer.length > 1_048_576) throw new ChatStreamError("invalid");
    let newline: number;
    while ((newline = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, newline).replace(/\r$/, "");
      buffer = buffer.slice(newline + 1);
      if (!line) {
        const next = event();
        if (next) yield next;
        if (finished) return;
      } else if (line.startsWith("data:")) {
        data.push(line.slice(5).replace(/^ /, ""));
        if (data.reduce((size, part) => size + part.length, 0) > 1_048_576)
          throw new ChatStreamError("invalid");
      }
    }
  }
  // A clean terminal event is required, including when the connection closes
  // after a result preview. Persisted history decides whether it actually saved.
  throw new ChatStreamError("incomplete");
}
