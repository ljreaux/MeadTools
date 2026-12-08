import { MeadToolsApiError } from "@meadtools/api-client";
import type { ChatConversationThreadResponse } from "@meadtools/api-contract/contracts";

/** Newest page wins when a refetch overlaps an older transcript page. */
export function conversationMessages(pages: readonly ChatConversationThreadResponse[]) {
  const messages = new Map<string, ChatConversationThreadResponse["messages"][number]>();
  for (const page of pages) {
    for (const message of page.messages) {
      if (!messages.has(message.id)) messages.set(message.id, message);
    }
  }
  return [...messages.values()].sort((a, b) => a.sequence - b.sequence);
}

/** Stored citations are untrusted links; only open ordinary web destinations. */
export function citationWebUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Hide retained private data when the server revokes access or removes a chat. */
export function privateChatUnavailable(error: unknown) {
  return error instanceof MeadToolsApiError && [401, 403, 404].includes(error.status);
}
