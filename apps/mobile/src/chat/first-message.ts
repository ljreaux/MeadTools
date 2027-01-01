import type { PreparedPhoto } from "@/photos/pick-photo";

type FirstMessage = { message: string; photo?: PreparedPhoto };

/**
 * The first message typed on the new-conversation screen. The conversation
 * is created only when that message is sent; the message waits here while
 * its thread opens, and the thread sends it once.
 */
const pending = new Map<string, FirstMessage>();

export function setFirstMessage(conversationId: string, first: FirstMessage) {
  pending.set(conversationId, first);
}

/** Returns the waiting message once, then forgets it. */
export function takeFirstMessage(
  conversationId: string
): FirstMessage | undefined {
  const first = pending.get(conversationId);
  pending.delete(conversationId);
  return first;
}
