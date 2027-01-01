import { MeadToolsApiError } from "@meadtools/api-client";
import { chatPhotoErrorResponseSchema } from "@meadtools/api-contract/chat";
import type {
  ChatMessageResponse,
  ChatPhotoErrorResponse
} from "@meadtools/api-contract/contracts";

export function submissionDelivery(
  clientMessageId: string,
  messages: readonly ChatMessageResponse[]
) {
  const message = messages.find(
    (item) => item.role === "user" && item.clientMessageId === clientMessageId
  );
  return message?.status ?? "unknown";
}

/** Why the server turned a photo away. Nothing is saved or charged when it does. */
export function chatPhotoRefusal(
  error: unknown
): ChatPhotoErrorResponse["code"] | undefined {
  if (!(error instanceof MeadToolsApiError)) return undefined;
  const parsed = chatPhotoErrorResponseSchema.safeParse(error.body);
  return parsed.success ? parsed.data.code : undefined;
}

export function chatSendErrorKey(error: unknown, withPhoto = false) {
  const refusal = chatPhotoRefusal(error);
  if (refusal) return `chatbotTest.photo.errors.${refusal}`;
  // The text is limited before sending, so only the photo can be too large.
  if (withPhoto && error instanceof MeadToolsApiError && error.status === 413)
    return "chatbotTest.photo.errors.PHOTO_TOO_LARGE";
  if (error instanceof MeadToolsApiError) {
    switch (error.status) {
      case 400:
      case 413:
        return "mobileChat.sendInvalid";
      case 401:
        return "mobileChat.sendSession";
      case 402:
        return "mobileChat.sendCredits";
      case 403:
        return "mobileChat.sendAccess";
      case 404:
        return "mobileChat.threadUnavailable";
      case 409:
        return "mobileChat.sendConflict";
      case 429:
        return "mobileChat.sendRateLimit";
    }
  }
  return "mobileChat.sendUnknown";
}
