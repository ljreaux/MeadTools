import { z } from "zod";

const isoDateTimeSchema = z.string().datetime({ offset: true });
export const chatConversationStateResponseSchema = z.enum([
  "active",
  "archived",
]);
export const chatContextKindResponseSchema = z.enum(["recipe", "brew"]);

export const chatConversationIdPathParamsSchema = z.object({
  conversationId: z.string().uuid(),
});

export const chatConversationListQuerySchema = z.object({
  state: chatConversationStateResponseSchema.optional(),
  query: z.string().trim().min(1).max(160).optional(),
  cursor: z.string().min(1).max(256).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const chatThreadQuerySchema = z.object({
  beforeSequence: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const createChatConversationRequestBodySchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
  })
  .strict();

export const updateChatConversationRequestBodySchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    state: chatConversationStateResponseSchema.optional(),
  })
  .strict()
  .refine((value) => value.title !== undefined || value.state !== undefined, {
    message: "At least one conversation field is required.",
  });

export const chatCitationResponseSchema = z.object({
  title: z.string(),
  url: z.string().url(),
});

export const chatConversationResponseSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  state: chatConversationStateResponseSchema,
  messageCount: z.number().int().nonnegative(),
  contentBytes: z.number().int().nonnegative(),
  lastActivityAt: isoDateTimeSchema,
  expiresAt: isoDateTimeSchema,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

/** One photo sent with a chat message, as `forwardedProps.photo`. */
export const chatPhotoUploadSchema = z
  .object({
    content_type: z.enum(["image/jpeg", "image/png", "image/webp"]),
    base64: z
      .string()
      .min(4)
      .max(4_194_304)
      .regex(
        /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/,
      ),
  })
  .strict();

/** Returned before anything is charged or added to the conversation. */
export const chatPhotoErrorResponseSchema = z.object({
  error: z.string(),
  code: z.enum([
    "PHOTOS_UNAVAILABLE",
    "INVALID_PHOTO",
    "PHOTO_TOO_LARGE",
    "CONVERSATION_LIMIT",
    "DAILY_LIMIT",
    "STORAGE_FULL",
  ]),
});

/** `not_saved`: a photo was sent but turned away, unreadable or not stored. */
export const chatMessagePhotoResponseSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("saved"),
    id: z.string().uuid(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  z.object({ status: z.literal("not_saved") }),
]);

export const chatMessageResponseSchema = z.object({
  id: z.string().uuid(),
  sequence: z.number().int().positive(),
  clientMessageId: z.string().nullable(),
  role: z.enum(["user", "assistant"]),
  status: z.enum(["pending", "complete", "failed", "cancelled"]),
  content: z.string(),
  citations: z.array(chatCitationResponseSchema),
  photo: chatMessagePhotoResponseSchema.nullish(),
  createdAt: isoDateTimeSchema,
  completedAt: isoDateTimeSchema.nullable(),
});

export const chatDraftResponseSchema = z.object({
  id: z.string().uuid(),
  revision: z.number().int().positive(),
  recipeDraftInput: z.unknown().nullable(),
  recipeData: z.unknown().nullable(),
  savedRecipeId: z.number().int().nullable(),
  createdAt: isoDateTimeSchema,
});

export const chatConversationsResponseSchema = z.object({
  conversations: z.array(chatConversationResponseSchema),
  nextCursor: z.string().nullable(),
});

export const chatConversationThreadResponseSchema = z.object({
  conversation: chatConversationResponseSchema,
  messages: z.array(chatMessageResponseSchema),
  nextBeforeSequence: z.number().int().positive().nullable(),
  latestDraft: chatDraftResponseSchema.nullable(),
});

export const createChatConversationResponseSchema = z.object({
  conversation: chatConversationResponseSchema,
});

export const updateChatConversationResponseSchema =
  createChatConversationResponseSchema;

export const chatPhotoPathParamsSchema = z.object({
  photoId: z.string().uuid(),
});

export const chatPhotoAccessQuerySchema = z.object({
  variant: z.enum(["image", "thumbnail"]).default("image"),
});

export const chatPhotoAccessResponseSchema = z.object({
  url: z.string().url(),
  expires_at: z.string().datetime(),
});

export const deleteChatConversationResponseSchema = z.object({
  deleted: z.literal(true),
});

export const chatConversationErrorResponseSchema = z.object({
  error: z.string(),
});

export const chatMessageContextResponseSchema = z.object({
  kind: chatContextKindResponseSchema,
  recordId: z.string(),
  label: z.string(),
});
