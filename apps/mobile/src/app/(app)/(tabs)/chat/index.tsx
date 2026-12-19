import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { CHAT_TURN_PREAUTHORIZATION_CREDITS } from "@meadtools/chat-domain";
import type { ChatConversationThreadResponse } from "@meadtools/api-contract/contracts";

import { ChatAccessBoundary } from "@/chat/access-boundary";
import { ChatComposer, ChatEmptyState, ChatIconButton, ChatNotice, ChatThreadLayout } from "@/chat/chat-ui";
import { setFirstMessage } from "@/chat/first-message";
import { useIsOnline } from "@/hooks/useIsOnline";
import { useSplitLayout } from "@/layout/split-layout";
import { useApiClient, useSession } from "@/providers/app-providers";

/**
 * The Chat tab opens here, ready to type. The conversation is created when
 * the first message is sent; its thread then opens and sends the message.
 */
export default function NewConversationScreen() {
  const { session } = useSession();
  return session ? (
    <ChatAccessBoundary key={session.id} userId={session.id}>
      <NewConversation userId={session.id} />
    </ChatAccessBoundary>
  ) : null;
}

function NewConversation({ userId }: { userId: number }) {
  const api = useApiClient();
  const client = useQueryClient();
  const online = useIsOnline();
  const { t } = useTranslation();
  const { mode, open } = useSplitLayout();
  const [draft, setDraft] = useState("");
  const credits = useQuery({ queryKey: ["account-credits", userId], queryFn: () => api.getCreditBalance(), retry: false });
  const create = useMutation({
    retry: false,
    // The message rides along as the mutation variable for onSuccess.
    mutationFn: (_message: string) => api.createChatConversation(),
    onSuccess: async ({ conversation }, message) => {
      // The thread starts empty, so it can show the message while it sends.
      client.setQueryData<{ pages: ChatConversationThreadResponse[]; pageParams: (number | undefined)[] }>(
        ["chat-thread", userId, conversation.id],
        { pages: [{ conversation, messages: [], nextBeforeSequence: null, latestDraft: null }], pageParams: [undefined] }
      );
      setFirstMessage(conversation.id, message);
      setDraft("");
      void client.invalidateQueries({ queryKey: ["chat-conversations", userId] });
      open({ pathname: "/chat/conversation/[conversationId]", params: { conversationId: conversation.id } });
    }
  });
  const message = draft.trim();
  const canSend = online && !create.isPending && Boolean(message);
  const lowCredits = credits.data && credits.data.availableCredits < CHAT_TURN_PREAUTHORIZATION_CREDITS;

  return (
    <>
      <Stack.Screen options={{
        headerRight: mode === "split" ? undefined : () => (
          <ChatIconButton label={t("mobileChat.conversations")} icon={{ ios: "clock.arrow.circlepath", android: "history" }}
            onPress={() => router.push("/chat/conversations")} />
        )
      }} />
      <ChatThreadLayout composer={
        <ChatComposer label={t("mobileChat.messageLabel")} placeholder={t("mobileChat.messagePlaceholder")}
          value={draft} onChangeText={(value) => { setDraft(value); if (create.isError) create.reset(); }}
          editable={!create.isPending} sending={false} canSend={canSend}
          onSend={() => { if (canSend) create.mutate(message); }} onStop={() => {}}
          sendLabel={t("mobileChat.send")} stopLabel={t("chatbotTest.stopStreaming")}
          hint={credits.data ? t("mobileChat.creditBalance", { count: credits.data.availableCredits }) : undefined}>
          {!online ? <ChatNotice text={t("mobileChat.onlineRequired")} /> : null}
          {create.isError ? <ChatNotice kind="error" text={t("mobileChat.createError")} /> : null}
          {lowCredits ? <ChatNotice text={t("mobileChat.creditWarning")} /> : null}
        </ChatComposer>
      }>
        <ChatEmptyState title={t("chatbotTest.emptyStateTitle")} body={t("chatbotTest.emptyState")} context={t("chatbotTest.emptyStateContext")} />
      </ChatThreadLayout>
    </>
  );
}
