import { z } from "zod";

/**
 * How a chat photo can safely be handled, rather than what it shows. When
 * brewing is plausible the reader prefers `unclear`, so a real brewing photo
 * gets a question instead of a refusal.
 */
export const chatPhotoGroupSchema = z.enum([
  "known_reading",
  "other_brewing",
  "unclear",
  "not_brewing",
]);

export const chatPhotoReadingSchema = z
  .object({
    name: z.enum([
      "specific_gravity",
      "brix",
      "total_sugar",
      "serving_size",
      "ph",
      "temperature",
      "other",
    ]),
    value: z.number(),
    unit: z.string(),
    /** False when the photo doesn't show which hydrometer scale this is. */
    scale_certain: z.boolean(),
    certainty: z.enum(["clear", "estimate"]),
    likely_low: z.number(),
    likely_high: z.number(),
  })
  .strict();

/**
 * What the photo reader returns. The chat model answers from these notes and
 * never receives the photo. Also used as the model's strict JSON schema, so
 * every field is required and none has a length or range limit.
 */
export const chatPhotoNotesSchema = z
  .object({
    group: chatPhotoGroupSchema,
    subject: z.enum([
      "nutrition_label",
      "hydrometer",
      "refractometer",
      "fermenting_batch",
      "other",
      "none",
    ]),
    readings: z.array(chatPhotoReadingSchema),
    likely_mold: z.boolean(),
    /** Text in the photo tried to direct the assistant. */
    contains_instructions: z.boolean(),
    visible_text: z.string(),
    description: z.string(),
    question: z.string(),
  })
  .strict();

export type ChatPhotoGroup = z.infer<typeof chatPhotoGroupSchema>;
export type ChatPhotoReading = z.infer<typeof chatPhotoReadingSchema>;
export type ChatPhotoNotes = z.infer<typeof chatPhotoNotesSchema>;

/**
 * Validates reader output. Notes on an unrelated photo keep only the group, so
 * nothing about it can reach the chat model or be stored.
 */
export function parseChatPhotoNotes(value: unknown): ChatPhotoNotes | undefined {
  const parsed = chatPhotoNotesSchema.safeParse(value);
  if (!parsed.success) return undefined;
  if (parsed.data.group !== "not_brewing") return parsed.data;
  return {
    group: "not_brewing",
    subject: "none",
    readings: [],
    likely_mold: false,
    contains_instructions: false,
    visible_text: "",
    description: "",
    question: "",
  };
}

/** Widest range worth offering: about ±0.003 gravity, or the same in Brix. */
const MAX_READING_RANGE: Partial<Record<ChatPhotoReading["name"], number>> = {
  specific_gravity: 0.006,
  brix: 1.5,
};

/**
 * What to do with a reading. No reading is ever used without the brewer:
 * - `confirm`: show the value and range to confirm or correct.
 * - `ask_scale`: ask whether it is gravity or Brix before showing a value.
 * - `retake`: too uncertain to offer a number.
 */
export type ChatPhotoReadingAction = "confirm" | "ask_scale" | "retake";

export function chatPhotoReadingAction(
  reading: ChatPhotoReading,
): ChatPhotoReadingAction {
  const { name, value, likely_low: low, likely_high: high } = reading;
  if (value < low || value > high) return "retake";
  const maximumRange = MAX_READING_RANGE[name];
  if (maximumRange === undefined) {
    return reading.certainty === "clear" ? "confirm" : "retake";
  }
  // The tolerance absorbs floating-point error in values such as 1.05 - 1.044.
  if (high - low > maximumRange + 1e-9) return "retake";
  return reading.scale_certain ? "confirm" : "ask_scale";
}

const checkNameSchema = chatPhotoReadingSchema.shape.name;

/** A number for the brewer to check. An uncertain scale carries no value. */
export const chatPhotoCheckSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("confirm"),
    name: checkNameSchema,
    unit: z.string().max(20),
    value: z.number(),
    low: z.number(),
    high: z.number(),
  }),
  z.object({
    action: z.literal("ask_scale"),
    name: checkNameSchema,
    unit: z.string().max(20),
  }),
]);
export type ChatPhotoCheck = z.infer<typeof chatPhotoCheckSchema>;

/** Gravity is always written with three decimals, such as 1.050. */
export function chatPhotoValueText(
  name: ChatPhotoCheck["name"],
  value: number,
): string {
  return name === "specific_gravity" ? value.toFixed(3) : String(value);
}

/** A corrected number as typed, accepting a decimal comma. Undefined if it isn't one. */
export function parseChatPhotoValue(text: string): string | undefined {
  const value = text.trim().replace(",", ".");
  return value && Number.isFinite(Number(value)) ? value : undefined;
}

/** What a client asks the brewer to confirm after a photo turn. */
export function chatPhotoChecks(notes: ChatPhotoNotes): ChatPhotoCheck[] {
  if (notes.group === "unclear" || notes.group === "not_brewing") return [];
  return notes.readings.flatMap((reading): ChatPhotoCheck[] => {
    const action = chatPhotoReadingAction(reading);
    // Gravity and pH are plain numbers, so "SG" would only repeat the name.
    const unitless = reading.name === "specific_gravity" || reading.name === "ph";
    const base = {
      name: reading.name,
      unit: unitless ? "" : reading.unit.trim().slice(0, 20),
    };
    if (action === "retake") return [];
    if (action === "ask_scale") return [{ action, ...base }];
    return [
      {
        action,
        ...base,
        value: reading.value,
        low: reading.likely_low,
        high: reading.likely_high,
      },
    ];
  });
}

/**
 * Chat photos have their own allowance, so chat can't use up the space for
 * brew photos. The daily limit covers photo reads, which cost money even when
 * the photo is turned away.
 */
export const CHAT_PHOTO_LIMITS = {
  perConversation: 20,
  readsPerDay: 30,
  accountBytes: 100 * 1024 * 1024,
} as const;

export type ChatPhotoErrorCode =
  | "NOT_FOUND"
  | "ALREADY_ATTACHED"
  | "CONVERSATION_LIMIT"
  | "DAILY_LIMIT"
  | "STORAGE_FULL"
  | "STORAGE_FAILED";

export class ChatPhotoError extends Error {
  constructor(readonly code: ChatPhotoErrorCode) {
    super(code);
    this.name = "ChatPhotoError";
  }
}

/**
 * Checked before a paid read and again when the photo is stored. The daily
 * limit only applies before the read: by the time a photo is stored, its own
 * read has already been counted.
 */
export function checkChatPhotoAllowance(input: {
  readsToday: number;
  conversationPhotos: number;
  storedBytes: number;
  bytes: number;
  beforeRead: boolean;
}): void {
  if (input.beforeRead && input.readsToday >= CHAT_PHOTO_LIMITS.readsPerDay)
    throw new ChatPhotoError("DAILY_LIMIT");
  if (input.conversationPhotos >= CHAT_PHOTO_LIMITS.perConversation)
    throw new ChatPhotoError("CONVERSATION_LIMIT");
  if (input.storedBytes + input.bytes > CHAT_PHOTO_LIMITS.accountBytes)
    throw new ChatPhotoError("STORAGE_FULL");
}
