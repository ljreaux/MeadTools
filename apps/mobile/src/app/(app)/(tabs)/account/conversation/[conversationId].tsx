import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { openURL } from "expo-linking";
import { useState } from "react";
import { ActivityIndicator, Alert, Keyboard, Text } from "react-native";
import { useTranslation } from "react-i18next";
import { chatConversationIdPathParamsSchema, updateChatConversationRequestBodySchema } from "@meadtools/api-contract/chat";
import type { UpdateChatConversationRequestBody } from "@meadtools/api-contract/contracts";
import { ChatAccessBoundary } from "@/chat/access-boundary";
import { citationWebUrl, conversationMessages, privateChatUnavailable } from "@/chat/conversation-data";
import { CalculatorScreen } from "@/components/calculator-ui";
import { useIsOnline } from "@/hooks/useIsOnline";
import { useThemeColors } from "@/hooks/useThemeColors";
import { StockButton, StockCard, StockInput, StockText, useStockStyles } from "@/inventory/stock-ui";
import { useApiClient, useSession } from "@/providers/app-providers";

export default function ConversationScreen() {
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const { session } = useSession();
  const { t } = useTranslation();
  if (!chatConversationIdPathParamsSchema.safeParse({ conversationId }).success) {
    return <CalculatorScreen><StockText kind="error">{t("mobileChat.threadUnavailable")}</StockText></CalculatorScreen>;
  }
  return session ? (
    <ChatAccessBoundary key={`${session.id}:${conversationId}`} userId={session.id}>
      <Conversation userId={session.id} conversationId={conversationId} />
    </ChatAccessBoundary>
  ) : null;
}

function Conversation({ userId, conversationId }: { userId: number; conversationId: string }) {
  const api = useApiClient();
  const client = useQueryClient();
  const online = useIsOnline();
  const { colors } = useThemeColors();
  const styles = useStockStyles();
  const { t } = useTranslation();
  const [title, setTitle] = useState<string | null>(null);
  const [titleInvalid, setTitleInvalid] = useState(false);
  const threadKey = ["chat-thread", userId, conversationId] as const;
  const thread = useInfiniteQuery({
    queryKey: threadKey,
    queryFn: ({ pageParam }) => api.getChatThread(conversationId, { beforeSequence: pageParam, limit: 30 }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => page.nextBeforeSequence ?? undefined,
    retry: false
  });
  const update = useMutation({
    retry: false,
    mutationFn: (input: UpdateChatConversationRequestBody) => api.updateChatConversation(conversationId, input),
    onSuccess: async () => {
      setTitle(null);
      await Promise.all([
        client.invalidateQueries({ queryKey: threadKey }),
        client.invalidateQueries({ queryKey: ["chat-conversations", userId] })
      ]);
    }
  });
  const remove = useMutation({
    retry: false,
    mutationFn: () => api.deleteChatConversation(conversationId),
    onSuccess: async () => {
      client.removeQueries({ queryKey: threadKey });
      await client.invalidateQueries({ queryKey: ["chat-conversations", userId] });
      router.replace("/(app)/(tabs)/account/conversations");
    }
  });
  const busy = update.isPending || remove.isPending;
  const unavailable = privateChatUnavailable(thread.error) || privateChatUnavailable(update.error) || privateChatUnavailable(remove.error);
  const current = unavailable ? undefined : thread.data?.pages[0]?.conversation;
  const messages = unavailable ? [] : conversationMessages(thread.data?.pages ?? []);
  const disabled = !online || busy || thread.isError || thread.isFetching;

  function saveTitle() {
    const parsed = updateChatConversationRequestBodySchema.safeParse({ title });
    setTitleInvalid(!parsed.success);
    if (!parsed.success || disabled) return;
    Keyboard.dismiss();
    update.mutate(parsed.data);
  }
  function confirmDelete() {
    if (disabled) return;
    Alert.alert(t("mobileChat.deleteTitle"), t("mobileChat.deleteDescription"), [
      { text: t("cancel"), style: "cancel" },
      { text: t("mobileChat.delete"), style: "destructive", onPress: () => remove.mutate() }
    ]);
  }
  return (
    <CalculatorScreen>
      <StockButton label={t("credits.refresh")} disabled={thread.isFetching || busy} onPress={() => { update.reset(); remove.reset(); void thread.refetch(); }} />
      {thread.isPending ? <ActivityIndicator accessibilityLabel={t("mobileChat.loadingThread")} color={colors.accent} /> : null}
      {thread.isError || unavailable ? <StockText kind="error">{t(unavailable ? "mobileChat.threadUnavailable" : "mobileChat.threadError")}</StockText> : null}
      {!online ? <StockText kind="muted">{t("mobileChat.onlineRequired")}</StockText> : null}
      {current ? (
        <>
          <StockCard>
            <StockText kind="heading">{current.title || t("mobileChat.untitled")}</StockText>
            <StockText kind="muted">{t(`mobileChat.${current.state}`)}</StockText>
            {title !== null ? (
              <>
                <StockInput accessibilityLabel={t("mobileChat.titleLabel")} value={title} maxLength={160} onChangeText={(value) => { setTitle(value); setTitleInvalid(false); }} returnKeyType="done" onSubmitEditing={saveTitle} editable={!busy} />
                {titleInvalid ? <StockText kind="error">{t("mobileChat.titleRequired")}</StockText> : null}
                <StockButton label={t("mobileChat.saveTitle")} disabled={disabled} onPress={saveTitle} />
                <StockButton label={t("cancel")} disabled={busy} onPress={() => { setTitle(null); setTitleInvalid(false); }} />
              </>
            ) : <StockButton label={t("mobileChat.rename")} disabled={disabled} onPress={() => { setTitle(current.title); setTitleInvalid(false); update.reset(); }} />}
            <StockButton label={t(current.state === "active" ? "mobileChat.archive" : "mobileChat.restore")} disabled={disabled} onPress={() => update.mutate({ state: current.state === "active" ? "archived" : "active" })} />
            <StockButton label={t("mobileChat.delete")} destructive disabled={disabled} onPress={confirmDelete} />
            {update.isError ? <StockText kind="error">{t("mobileChat.updateError")}</StockText> : null}
            {remove.isError ? <StockText kind="error">{t("mobileChat.deleteError")}</StockText> : null}
          </StockCard>
          {thread.hasNextPage ? <StockButton label={t("mobileChat.loadOlder")} disabled={thread.isFetching || busy} onPress={() => { void thread.fetchNextPage(); }} /> : null}
          {!messages.length ? <StockText kind="muted">{t("mobileChat.noMessages")}</StockText> : null}
          {messages.map((message) => (
            <StockCard key={message.id}>
              <StockText kind="heading">{t(message.role === "user" ? "mobileChat.you" : "mobileChat.assistant")}</StockText>
              {message.content ? <Text selectable style={styles.body}>{message.content}</Text> : null}
              {message.status !== "complete" ? <StockText kind={message.status === "failed" ? "error" : "muted"}>{t(`mobileChat.messageStatus.${message.status}`)}</StockText> : null}
              {message.citations.map((citation, index) => {
                const url = citationWebUrl(citation.url);
                return url ? <StockButton key={`${index}:${url}`} label={citation.title || url} onPress={() => { void openURL(url).catch(() => Alert.alert(t("mobileChat.citationError"))); }} /> : null;
              })}
            </StockCard>
          ))}

        </>
      ) : null}
    </CalculatorScreen>
  );
}
