import type { ChatPhotoNotes } from "@meadtools/chat-domain";
import type { ChatPhotoUpload } from "@meadtools/api-contract/contracts";
import { normalizeBrewImage } from "@/lib/brews/imageProcessing";
import {
  recordChatbotPhotoUsage,
  recordChatbotProviderAttempt,
  type ChatbotPhotoUsage,
} from "@/lib/db/chatbot-usage";
import type { PreparedChatPhoto } from "@/lib/db/chat-photos";
import type { ModelTokenPricing } from "@meadtools/credit-accounting";
import type { ChatModelClient } from "./chat-model";
import {
  isMeadScopedRequest,
  type ChatRequest,
  type ChatTurnEvent,
} from "./chat-service";
import { readChatPhoto } from "./photo-reader";

/** Resizes the photo, strips its metadata and puts transparent areas on white. */
export function prepareChatPhoto(
  upload: ChatPhotoUpload,
): Promise<PreparedChatPhoto> {
  return normalizeBrewImage(
    Buffer.from(upload.base64, "base64"),
    upload.content_type,
    { forReading: true },
  );
}

export type TurnPhoto = {
  /** Null when the reader's answer was unusable. It is still charged. */
  notes: ChatPhotoNotes | null;
  billing: ChatbotPhotoUsage;
};

/** Reads the turn's photo, recording the attempt before and the usage after. */
export async function readTurnPhoto(options: {
  client: ChatModelClient;
  requestId: string;
  userId: number;
  message: string;
  photo: PreparedChatPhoto;
  pricing: { id: string; pricing: ModelTokenPricing };
  onEvent: (event: ChatTurnEvent) => void;
}): Promise<TurnPhoto> {
  options.onEvent({ type: "tool_call", toolName: "read_photo" });
  await recordChatbotProviderAttempt({ requestId: options.requestId });
  const read = await readChatPhoto({
    client: options.client,
    userId: options.userId,
    message: options.message,
    image: {
      mediaType: "image/webp",
      base64: options.photo.image.toString("base64"),
    },
  });
  await recordChatbotPhotoUsage({
    requestId: options.requestId,
    model: read.model,
    pricingVersionId: options.pricing.id,
    providerRequestId: read.providerRequestId,
    usage: read.usage,
  });
  options.onEvent({
    type: "tool_result",
    toolName: "read_photo",
    status: read.notes ? "ok" : "error",
  });
  return {
    notes: read.notes ?? null,
    billing: {
      usage: read.usage,
      pricing: options.pricing.pricing,
      pricingVersionId: options.pricing.id,
    },
  };
}

const offTopicPhotoAnswer =
  "That photo doesn’t look related to brewing, so I haven’t kept it. I can help with nutrition labels, hydrometers, refractometers, a batch in progress, equipment, ingredients and brewing notes. What would you like to make or troubleshoot?";

const unreadablePhotoAnswer =
  "I couldn’t read that photo. Try again in better light with the subject filling the frame, or type what you’d like me to look at.";

/**
 * A fixed answer for a photo the chat model can't help with, or undefined when
 * it should answer. A brewing question is still answered when its photo is off
 * topic or unreadable.
 */
export function answerWithoutChatModel(
  request: ChatRequest,
  notes: ChatPhotoNotes | null,
): string | undefined {
  if (notes && notes.group !== "not_brewing") return undefined;
  const message = request.messages.at(-1)?.content;
  if (message && isMeadScopedRequest(request)) return undefined;
  return notes ? offTopicPhotoAnswer : unreadablePhotoAnswer;
}
