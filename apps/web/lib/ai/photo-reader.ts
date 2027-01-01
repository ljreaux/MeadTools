import {
  chatPhotoNotesSchema,
  parseChatPhotoNotes,
  type ChatPhotoNotes,
} from "@meadtools/chat-domain";
import { photoReaderInstructions, photoReaderRequest } from "@meadtools/recipe-agent";
import { z } from "zod";
import type { ChatImage, ChatModelClient, ChatUsage } from "./chat-model";

/** Needs an active row in `credit_pricing_versions`. */
export const CHAT_PHOTO_MODEL = "gpt-6.2-sol";

/** Includes reasoning. Long handwritten logs used under 1,200 in testing. */
export const CHAT_PHOTO_MAX_OUTPUT_TOKENS = 1_500;

const notesJsonSchema: Record<string, unknown> =
  z.toJSONSchema(chatPhotoNotesSchema);
delete notesJsonSchema.$schema;

export type ChatPhotoReadResult = {
  /** Undefined when the model's answer was cut off or unusable. */
  notes: ChatPhotoNotes | undefined;
  /** Always present: an unusable answer has still been paid for. */
  usage: ChatUsage;
  providerRequestId: string;
  model: string;
};

/**
 * Reads one photo with one model call and never retries. The caller supplies
 * the client, records the provider attempt and settles the usage.
 *
 * The image must already be resized, stripped of metadata and flattened onto
 * white: a transparent label otherwise reaches the model as black.
 */
export async function readChatPhoto(options: {
  client: ChatModelClient;
  userId: number;
  message: string;
  image: Omit<ChatImage, "detail">;
}): Promise<ChatPhotoReadResult> {
  const completion = await options.client.complete({
    userId: options.userId,
    maxOutputTokens: CHAT_PHOTO_MAX_OUTPUT_TOKENS,
    reasoningEffort: "medium",
    responseFormat: {
      type: "json_schema",
      json_schema: { name: "photo_notes", strict: true, schema: notesJsonSchema },
    },
    messages: [
      { role: "system", content: photoReaderInstructions },
      {
        role: "user",
        content: photoReaderRequest(options.message),
        images: [{ ...options.image, detail: "high" }],
      },
    ],
  });
  return {
    notes: parseChatPhotoNotes(parseJson(completion.message.content)),
    usage: completion.usage,
    providerRequestId: completion.id,
    model: completion.model,
  };
}

function parseJson(content: string | null): unknown {
  try {
    return content ? JSON.parse(content) : undefined;
  } catch {
    return undefined;
  }
}
