/**
 * The first message typed on the new-conversation screen. The conversation
 * is created only when that message is sent; the message waits here while
 * its thread opens, and the thread sends it once.
 */
const pending = new Map<string, string>();

export function setFirstMessage(conversationId: string, message: string) {
  pending.set(conversationId, message);
}

/** Returns the waiting message once, then forgets it. */
export function takeFirstMessage(conversationId: string): string | undefined {
  const message = pending.get(conversationId);
  pending.delete(conversationId);
  return message;
}
