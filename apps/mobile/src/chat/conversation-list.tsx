import { useInfiniteQuery } from "@tanstack/react-query";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Keyboard, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { AppSymbol } from "@/components/app-symbol";
import { CalculatorScreen, Segmented } from "@/components/calculator-ui";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import { StockCard } from "@/inventory/stock-ui";
import { useSplitLayout } from "@/layout/split-layout";
import { useApiClient, useSession } from "@/providers/app-providers";

import { ChatEmptyState, ChatNotice, ChatPill, useChatStyles } from "./chat-ui";
import { privateChatUnavailable } from "./conversation-data";

/** Where "New conversation" goes: the Chat tab's first screen, ready to type. */
export function startNewConversation() {
  router.dismissTo("/chat" as Href);
}

/**
 * Past conversations with search and the archive. On phones it's a screen
 * of its own; beside a conversation on expanded windows it's the list pane.
 */
export function ConversationList({ userId }: { userId: number }) {
  const api = useApiClient();
  const { colors } = useThemeColors();
  const { t, i18n } = useTranslation();
  const styles = useChatStyles();
  const { open, selectedId } = useSplitLayout();
  const [state, setState] = useState<"active" | "archived">("active");
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const list = useInfiniteQuery({
    queryKey: ["chat-conversations", userId, state, query],
    queryFn: ({ pageParam }) =>
      api.listChatConversations({
        state,
        query: query || undefined,
        cursor: pageParam,
        limit: 20
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false
  });
  const conversations = privateChatUnavailable(list.error)
    ? []
    : [
        ...new Map(
          list.data?.pages.flatMap((page) =>
            page.conversations.map((item) => [item.id, item] as const)
          )
        ).values()
      ];
  function search() {
    Keyboard.dismiss();
    setQuery(input.trim());
  }
  const dateFormat = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium"
  });

  return (
    <>
      <TextField
        accessibilityLabel={t("mobileChat.search")}
        placeholder={t("mobileChat.search")}
        value={input}
        onChangeText={setInput}
        maxLength={160}
        returnKeyType="search"
        onSubmitEditing={search}
        clearButtonMode="while-editing"
        onEndEditing={() => {
          if (!input.trim() && query) setQuery("");
        }}
      />
      <Segmented
        label={t("mobileChat.conversationState")}
        options={["active", "archived"] as const}
        value={state}
        onChange={setState}
        optionLabel={(value) => t(`mobileChat.${value}`)}
      />
      {list.isPending ? (
        <ActivityIndicator
          accessibilityLabel={t("mobileChat.loadingConversations")}
          color={colors.accent}
        />
      ) : null}
      {list.isError ? (
        <ChatNotice kind="error" text={t("mobileChat.listError")}>
          <ChatPill
            icon={{ ios: "arrow.clockwise", android: "refresh" }}
            label={t("credits.refresh")}
            disabled={list.isFetching}
            onPress={() => {
              void list.refetch();
            }}
          />
        </ChatNotice>
      ) : null}
      {list.data && !conversations.length ? (
        <ChatEmptyState
          title={t(
            query || state === "archived"
              ? "mobileChat.noConversations"
              : "chatbotTest.emptyStateTitle"
          )}
        >
          {state === "active" && !query ? (
            <Button
              label={t("mobileChat.newConversation")}
              primary
              onPress={startNewConversation}
            />
          ) : null}
        </ChatEmptyState>
      ) : null}
      {conversations.length ? (
        <StockCard>
          {conversations.map((item, index) => {
            const selected = item.id === selectedId;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="link"
                accessibilityState={{ selected }}
                accessibilityLabel={`${item.title || t("mobileChat.untitled")}, ${dateFormat.format(new Date(item.updatedAt))}`}
                onPress={() =>
                  open({
                    pathname: "/chat/conversation/[conversationId]",
                    params: { conversationId: item.id }
                  })
                }
                style={({ pressed }) => [
                  styles.listRow,
                  index > 0 && styles.listDivider,
                  selected && styles.listRowSelected,
                  pressed && styles.dim
                ]}
              >
                <View style={styles.listIcon}>
                  <AppSymbol
                    name={{
                      ios: "bubble.left.and.bubble.right",
                      android: "forum"
                    }}
                    size={16}
                    tintColor={colors.text}
                  />
                </View>
                <View style={styles.listText}>
                  <Text numberOfLines={2} style={styles.listTitle}>
                    {item.title || t("mobileChat.untitled")}
                  </Text>
                  <Text style={styles.caption}>
                    {dateFormat.format(new Date(item.updatedAt))}
                  </Text>
                </View>
                <Text importantForAccessibility="no" style={styles.chevron}>
                  ›
                </Text>
              </Pressable>
            );
          })}
        </StockCard>
      ) : null}
      {list.hasNextPage ? (
        <ChatPill
          label={
            list.isFetchNextPageError
              ? t("mobileAccount.retry")
              : t("credits.loadMore")
          }
          disabled={list.isFetching}
          onPress={() => {
            void list.fetchNextPage();
          }}
        />
      ) : null}
    </>
  );
}

/** The list beside a conversation on expanded windows, with New conversation first. */
export function ConversationListPane() {
  const { session } = useSession();
  const { t } = useTranslation();
  return session ? (
    <CalculatorScreen key={session.id}>
      <Button
        label={t("mobileChat.newConversation")}
        primary
        onPress={startNewConversation}
      />
      <ConversationList userId={session.id} />
    </CalculatorScreen>
  ) : null;
}
