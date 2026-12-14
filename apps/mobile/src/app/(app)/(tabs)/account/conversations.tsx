import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { AppSymbol } from "@/components/app-symbol";
import { useState } from "react";
import { ActivityIndicator, Keyboard, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { ChatEmptyState, ChatIconButton, ChatNotice, ChatPill, useChatStyles } from "@/chat/chat-ui";
import { privateChatUnavailable } from "@/chat/conversation-data";
import { ChatAccessBoundary } from "@/chat/access-boundary";
import { CalculatorScreen, Segmented } from "@/components/calculator-ui";
import { Pressable } from "@/components/pressable";
import { useIsOnline } from "@/hooks/useIsOnline";
import { useThemeColors } from "@/hooks/useThemeColors";
import { StockButton, StockCard, StockInput } from "@/inventory/stock-ui";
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
  const { t, i18n } = useTranslation();
  const styles = useChatStyles();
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
  const openConversation = (id: string) => router.push({ pathname: "/(app)/(tabs)/account/conversation/[conversationId]", params: { conversationId: id } });
  const dateFormat = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" });
  return (
    <CalculatorScreen>
      <Stack.Screen options={{
        headerRight: () => (
          <View style={styles.headerActions}>
            <ChatIconButton label={t("credits.refresh")} icon={{ ios: "arrow.clockwise", android: "refresh" }} disabled={list.isFetching} onPress={() => { void list.refetch(); }} />
            <ChatIconButton label={t("mobileChat.newConversation")} icon={{ ios: "square.and.pencil", android: "edit_square" }} disabled={!online || create.isPending} onPress={() => create.mutate()} />
          </View>
        )
      }} />
      {create.isError ? <ChatNotice kind="error" text={t("mobileChat.createError")} /> : null}
      {!online ? <ChatNotice text={t("mobileChat.onlineRequired")} /> : null}
      <StockInput accessibilityLabel={t("mobileChat.search")} placeholder={t("mobileChat.search")} value={input} onChangeText={setInput}
        maxLength={160} returnKeyType="search" onSubmitEditing={search} clearButtonMode="while-editing"
        onEndEditing={() => { if (!input.trim() && query) setQuery(""); }} />
      <Segmented label={t("mobileChat.conversationState")} options={["active", "archived"] as const} value={state} onChange={setState} optionLabel={(value) => t(`mobileChat.${value}`)} />
      {list.isPending ? <ActivityIndicator accessibilityLabel={t("mobileChat.loadingConversations")} color={colors.accent} /> : null}
      {list.isError ? <ChatNotice kind="error" text={t("mobileChat.listError")} /> : null}
      {list.data && !conversations.length ? (
        <ChatEmptyState title={t(query || state === "archived" ? "mobileChat.noConversations" : "chatbotTest.emptyStateTitle")}
          body={query || state === "archived" ? undefined : t("chatbotTest.emptyState")}>
          {state === "active" ? <StockButton label={t("mobileChat.newConversation")} primary disabled={!online || create.isPending} onPress={() => create.mutate()} /> : null}
        </ChatEmptyState>
      ) : null}
      {conversations.length ? <StockCard>{conversations.map((item, index) => (
        <Pressable key={item.id} accessibilityRole="link" accessibilityLabel={`${item.title || t("mobileChat.untitled")}, ${dateFormat.format(new Date(item.updatedAt))}`}
          onPress={() => openConversation(item.id)}
          style={({ pressed }) => [styles.listRow, index > 0 && styles.listDivider, pressed && styles.dim]}>
          <View style={styles.listIcon}>
            <AppSymbol name={{ ios: "bubble.left.and.bubble.right", android: "forum" }} size={16} tintColor={colors.text} />
          </View>
          <View style={styles.listText}>
            <Text numberOfLines={2} style={styles.listTitle}>{item.title || t("mobileChat.untitled")}</Text>
            <Text style={styles.caption}>{dateFormat.format(new Date(item.updatedAt))}</Text>
          </View>
          <Text importantForAccessibility="no" style={styles.chevron}>›</Text>
        </Pressable>
      ))}</StockCard> : null}
      {list.hasNextPage ? <ChatPill label={list.isFetchNextPageError ? t("mobileAccount.retry") : t("credits.loadMore")} disabled={list.isFetching} onPress={() => { void list.fetchNextPage(); }} /> : null}
    </CalculatorScreen>
  );
}
