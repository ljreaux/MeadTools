import { MeadToolsApiError } from "@meadtools/api-client";
import type { ChatMessageResponse } from "@meadtools/api-contract/contracts";

export function submissionDelivery(clientMessageId: string, messages: readonly ChatMessageResponse[]) {
  const message = messages.find((item) => item.role === "user" && item.clientMessageId === clientMessageId);
  return message?.status ?? "unknown";
}

export function chatSendErrorKey(error: unknown) {
  if (error instanceof MeadToolsApiError) {
    switch (error.status) {
      case 400: case 413: return "mobileChat.sendInvalid";
      case 401: return "mobileChat.sendSession";
      case 402: return "mobileChat.sendCredits";
      case 403: return "mobileChat.sendAccess";
      case 404: return "mobileChat.threadUnavailable";
      case 409: return "mobileChat.sendConflict";
      case 429: return "mobileChat.sendRateLimit";
    }
  }
  return "mobileChat.sendUnknown";
}
