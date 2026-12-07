import { useEffect, useRef, useState } from "react";
import {
  ChatRequestError,
  createChatClient,
  describeChatError,
  type ChatAnswer,
  type ChatRequest,
  type ChatSession
} from "@/lib/mead2026/chat";

import { apiBaseUrl } from "@/lib/api";

const client = createChatClient(apiBaseUrl);
export type ChatExchange = { request: ChatRequest; response?: ChatAnswer };
type ChatFailure = ReturnType<typeof describeChatError> & {
  retryAt: number | null;
  canEdit: boolean;
};

export function useBjcpChat() {
  const sessionRef = useRef<ChatSession | null>(null);
  const pendingRef = useRef<ChatRequest | null>(null);
  const operation = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const [session, setSession] = useState<{
    expiresAt: string;
    remainingTurns: number;
  } | null>(null);
  const [exchanges, setExchanges] = useState<ChatExchange[]>([]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ChatFailure | null>(null);
  const [now, setNow] = useState(Date.now);
  const expired = !!session && Date.parse(session.expiresAt) <= now;
  const ended = expired || !!failure?.ended || session?.remainingTurns === 0;
  const cooldown = failure?.retryAt
    ? Math.max(0, Math.ceil((failure.retryAt - now) / 1000))
    : 0;

  useEffect(() => {
    if (!session && !failure?.retryAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [session, failure?.retryAt]);

  useEffect(
    () => () => {
      generation.current++;
      operation.current?.abort();
    },
    []
  );

  const run = async (request: ChatRequest) => {
    if (operation.current) return;
    const currentGeneration = generation.current;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true);
    setFailure(null);

    try {
      if (!sessionRef.current) {
        const created = await client.createSession(controller.signal);
        if (generation.current !== currentGeneration) return;
        sessionRef.current = created;
        setSession({
          expiresAt: created.expiresAt,
          remainingTurns: created.remainingTurns
        });
      }
      if (sessionRef.current.remainingTurns === 0)
        throw new ChatRequestError(
          "Session quota reached.",
          429,
          "SESSION_QUOTA"
        );
      const response = await client.sendTurn(
        sessionRef.current,
        request,
        controller.signal
      );
      if (generation.current !== currentGeneration) return;
      sessionRef.current = {
        ...sessionRef.current,
        expiresAt: response.expiresAt,
        remainingTurns: response.usage.remainingTurns
      };
      setSession({
        expiresAt: response.expiresAt,
        remainingTurns: response.usage.remainingTurns
      });
      setExchanges((previous) =>
        previous.map((exchange) =>
          exchange.request.requestId === request.requestId
            ? { ...exchange, response }
            : exchange
        )
      );
      pendingRef.current = null;
    } catch (error) {
      if (generation.current !== currentGeneration) return;
      const detail =
        error instanceof ChatRequestError
          ? error
          : new ChatRequestError("The request failed.");
      setFailure({
        ...describeChatError(detail),
        retryAt: detail.retryAt,
        canEdit: detail.status === 400 || detail.status === 413
      });
    } finally {
      if (generation.current === currentGeneration) {
        operation.current = null;
        setNow(Date.now());
        setBusy(false);
      }
    }
  };

  const send = (message: string) => {
    if (
      operation.current ||
      pendingRef.current ||
      ended ||
      !message.trim() ||
      message.trim().length > 2000
    )
      return false;
    const request = { requestId: crypto.randomUUID(), message: message.trim() };
    pendingRef.current = request;
    setExchanges((previous) => [...previous, { request }]);
    void run(request);
    return true;
  };

  const retry = () => {
    if (pendingRef.current && failure?.retryable && !cooldown && !ended)
      void run(pendingRef.current);
  };

  const editPending = () => {
    if (operation.current || !failure?.canEdit || !pendingRef.current)
      return null;
    const request = pendingRef.current;
    pendingRef.current = null;
    setExchanges((previous) =>
      previous.filter(
        (exchange) => exchange.request.requestId !== request.requestId
      )
    );
    setFailure(null);
    return request.message;
  };

  const reset = () => {
    generation.current++;
    operation.current?.abort();
    operation.current = null;
    sessionRef.current = null;
    pendingRef.current = null;
    setSession(null);
    setExchanges([]);
    setFailure(null);
    setBusy(false);
    setNow(Date.now());
  };

  return {
    session,
    exchanges,
    busy,
    failure,
    expired,
    ended,
    cooldown,
    hasPending: !!pendingRef.current,
    send,
    retry,
    reset,
    editPending
  };
}
