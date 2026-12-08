import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { randomUUID } from "expo-crypto";
import { MeadToolsApiError } from "@meadtools/api-client";
import { chatTurnSubmissionSchema, type ChatTurnSubmission, type NativeChatStreamEvent } from "@meadtools/chat-domain/stream";
import type { ChatMessageResponse } from "@meadtools/api-contract/contracts";
import { createMobileApiClient } from "@/api/client";
import { useSession } from "@/providers/app-providers";
import { chatSendErrorKey, submissionDelivery } from "./send-state";

type Tool = { name: string; status: "running" | "ok" | "error" };
type Turn = { submission: ChatTurnSubmission; preview: string; tools: Tool[]; phase: "sending" | "uncertain"; canRetrySame: boolean };

export function useChatTurn(userId: number, conversationId: string) {
  const client = useQueryClient();
  const { getAccessTokenForUser } = useSession();
  const api = useMemo(() => createMobileApiClient(() => getAccessTokenForUser(userId)), [getAccessTokenForUser, userId]);
  const [draft, setDraft] = useState("");
  const [turn, setTurn] = useState<Turn | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [accessLost, setAccessLost] = useState(false);
  const active = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const latest = useRef<Turn | null>(null);
  useEffect(() => { latest.current = turn; }, [turn]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; active.current?.abort(); }; }, []);
  useFocusEffect(useCallback(() => () => { active.current?.abort(); }, []));
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => { if (state !== "active") active.current?.abort(); });
    return () => subscription.remove();
  }, []);

  const reload = useCallback(async () => {
    const page = await api.getChatThread(conversationId, { limit: 30 });
    client.setQueryData(["chat-thread", userId, conversationId], { pages: [page], pageParams: [undefined] });
    void client.invalidateQueries({ queryKey: ["chat-conversations", userId] });
    void client.invalidateQueries({ queryKey: ["chat-credit-activity", userId] });
    void client.invalidateQueries({ queryKey: ["account-credits", userId] });
    return page.messages;
  }, [api, client, conversationId, userId]);

  const reconcile = useCallback((submission: ChatTurnSubmission, messages: ChatMessageResponse[]) => {
    const delivery = submissionDelivery(submission.clientMessageId, messages);
    if (delivery === "complete" || delivery === "failed" || delivery === "cancelled") {
      setTurn(null);
      if (delivery === "complete") setErrorKey(null);
    } else {
      setTurn({ submission, preview: "", tools: [], phase: "uncertain", canRetrySame: delivery === "unknown" });
    }
  }, []);

  async function checkDelivery() {
    if (active.current || checking) return;
    setChecking(true);
    try {
      const messages = await reload();
      if (mounted.current) {
        setAccessLost(false);
        if (latest.current) reconcile(latest.current.submission, messages);
      }
    } catch (error) {
      if (mounted.current) {
        setErrorKey(chatSendErrorKey(error));
        if (error instanceof MeadToolsApiError && [401, 403, 404].includes(error.status)) setAccessLost(true);
      }
    } finally { if (mounted.current) setChecking(false); }
  }

  function apply(event: NativeChatStreamEvent) {
    if (!mounted.current) return;
    setTurn((current) => {
      if (!current) return current;
      if (event.type === "answer_reset") return { ...current, preview: "" };
      if (event.type === "answer_delta") return { ...current, preview: current.preview + event.delta };
      if (event.type === "result") return { ...current, preview: event.answer };
      if (event.type === "tool_call") return { ...current, tools: [...current.tools.slice(-49), { name: event.toolName, status: "running" }] };
      if (event.type === "tool_result") {
        const tools = [...current.tools];
        let index = tools.length - 1;
        while (index >= 0 && !(tools[index].name === event.toolName && tools[index].status === "running")) index--;
        if (index !== -1) tools[index] = { name: event.toolName, status: event.status === "ok" ? "ok" : "error" };
        return { ...current, tools };
      }
      return current;
    });
  }

  async function send(message: string, retrySame?: ChatTurnSubmission) {
    if (active.current || checking || (latest.current && !retrySame)) return;
    const parsed = chatTurnSubmissionSchema.safeParse(retrySame ?? { conversationId, clientMessageId: randomUUID(), message });
    if (!parsed.success) { setErrorKey("mobileChat.sendInvalid"); return; }
    const submission = parsed.data;
    const controller = new AbortController();
    active.current = controller;
    if (draft.trim() === submission.message) setDraft("");
    setTurn({ submission, preview: "", tools: [], phase: "sending", canRetrySame: false });
    setErrorKey(null);
    let failure: unknown;
    try {
      for await (const event of api.streamChatMessage(submission, { signal: controller.signal })) apply(event);
    } catch (error) {
      failure = error;
      if (mounted.current) {
        setErrorKey(controller.signal.aborted ? "mobileChat.sendStopped" : chatSendErrorKey(error));
        if (error instanceof MeadToolsApiError && [401, 403, 404].includes(error.status)) setAccessLost(true);
      }
    } finally {
      if (mounted.current) {
        // Abort discards the preview, never the server's durable transcript.
        setTurn({ submission, preview: "", tools: [], phase: "uncertain", canRetrySame: false });
        setChecking(true);
        try {
          const messages = await reload();
          if (mounted.current) {
            const delivery = submissionDelivery(submission.clientMessageId, messages);
            if (delivery === "unknown" && failure instanceof MeadToolsApiError && [400, 401, 402, 403, 404, 413, 429].includes(failure.status)) {
              setTurn(null);
              setDraft((current) => current || submission.message);
            } else reconcile(submission, messages);
          }
        } catch {
          // The request may have reached the server. Check delivery before any
          // fresh ID is offered; retrying the same ID cannot duplicate a turn.
        } finally { if (mounted.current) setChecking(false); }
      }
      active.current = null;
    }
  }

  return { turn, draft, setDraft, errorKey, accessLost, checking, busy: turn?.phase === "sending" || checking,
    send, checkDelivery, stop: () => active.current?.abort(),
    retrySame: () => { const current = latest.current; if (current?.canRetrySame) void send(current.submission.message, current.submission); } };
}
