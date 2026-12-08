import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Keyboard } from "react-native";
import { useTranslation } from "react-i18next";
import { privateChatUnavailable } from "@/chat/conversation-data";
import { ChatAccessBoundary } from "@/chat/access-boundary";
import { CalculatorScreen, Segmented } from "@/components/calculator-ui";
import { useIsOnline } from "@/hooks/useIsOnline";
import { useThemeColors } from "@/hooks/useThemeColors";
import { StockButton, StockCard, StockInput, StockLinkRow, StockText } from "@/inventory/stock-ui";
import { useApiClient, useSession } from "@/providers/app-providers";

export default function ConversationsScreen() {
  const { session } = useSession();
  return session ? (
    <ChatAccessBoundary key={session.id} userId={session.id}>
      <Conversations userId={session.id} />
    </ChatAccessBoundary>
  ) : null;
}

function Conversations({ userId }: { userId: number }) {
  const api = useApiClient();
  const client = useQueryClient();
  const online = useIsOnline();
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const [state, setState] = useState<"active" | "archived">("active");
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const list = useInfiniteQuery({
    queryKey: ["chat-conversations", userId, state, query],
    queryFn: ({ pageParam }) => api.listChatConversations({ state, query: query || undefined, cursor: pageParam, limit: 20 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false
  });
  const create = useMutation({
    retry: false,
    mutationFn: () => api.createChatConversation(),
    onSuccess: async ({ conversation }) => {
      await client.invalidateQueries({ queryKey: ["chat-conversations", userId] });
      router.push({ pathname: "/(app)/(tabs)/account/conversation/[conversationId]", params: { conversationId: conversation.id } });
    }
  });
  const conversations = privateChatUnavailable(list.error) || privateChatUnavailable(create.error) ? [] : [...new Map(list.data?.pages.flatMap((page) => page.conversations.map((item) => [item.id, item] as const))).values()];
  function search() { Keyboard.dismiss(); setQuery(input.trim()); }
  return (
    <CalculatorScreen>
      <StockButton label={t("mobileChat.newConversation")} primary disabled={!online || create.isPending} onPress={() => create.mutate()} />
      {create.isError ? <StockText kind="error">{t("mobileChat.createError")}</StockText> : null}
      {!online ? <StockText kind="muted">{t("mobileChat.onlineRequired")}</StockText> : null}
      <Segmented label={t("mobileChat.conversationState")} options={["active", "archived"] as const} value={state} onChange={setState} optionLabel={(value) => t(`mobileChat.${value}`)} />
      <StockInput accessibilityLabel={t("mobileChat.search")} placeholder={t("mobileChat.search")} value={input} onChangeText={setInput} maxLength={160} returnKeyType="search" onSubmitEditing={search} />
      <StockButton label={t("mobileChat.search")} onPress={search} />
      <StockButton label={t("credits.refresh")} disabled={list.isFetching} onPress={() => { void list.refetch(); }} />
      {list.isPending ? <ActivityIndicator accessibilityLabel={t("mobileChat.loadingConversations")} color={colors.accent} /> : null}
      {list.isError ? <StockText kind="error">{t("mobileChat.listError")}</StockText> : null}
      {list.data && !conversations.length ? <StockText kind="muted">{t("mobileChat.noConversations")}</StockText> : null}
      {conversations.length ? <StockCard>{conversations.map((item, index) => (
        <StockLinkRow key={item.id} first={index === 0} label={item.title || t("mobileChat.untitled")}
          onPress={() => router.push({ pathname: "/(app)/(tabs)/account/conversation/[conversationId]", params: { conversationId: item.id } })} />
      ))}</StockCard> : null}
      {list.hasNextPage ? <StockButton label={list.isFetchNextPageError ? t("mobileAccount.retry") : t("credits.loadMore")} disabled={list.isFetching} onPress={() => { void list.fetchNextPage(); }} /> : null}
    </CalculatorScreen>
  );
}
