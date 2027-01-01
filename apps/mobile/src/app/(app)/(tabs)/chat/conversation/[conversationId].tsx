import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { AppSymbol } from "@/components/app-symbol";
import { MenuSheet } from "@/recipes/line-menu";
import {
  ChatAction,
  ChatCitation,
  ChatComposer,
  ChatEmptyState,
  ChatIconButton,
  ChatMessage,
  ChatNotice,
  ChatPill,
  ChatThreadLayout,
  ChatTyping,
  useChatStyles
} from "@/chat/chat-ui";
import { ChatBrewActionCard } from "@/chat/brew-action-card";
import { ChatMessagePhoto } from "@/chat/message-photo";
import { ChatPhotoCheckCard } from "@/chat/photo-check-card";
import { ChatRecipeDraftCard } from "@/chat/recipe-draft-card";
import {
  chatProgress,
  latestRetryableUserMessageId,
  CHAT_TURN_PREAUTHORIZATION_CREDITS
} from "@meadtools/chat-domain";
import { useChatTurn } from "@/chat/use-chat-turn";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient
} from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Fragment, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  ScrollView,
  Text,
  TextInput,
  View
} from "react-native";
import { useTranslation } from "react-i18next";
import {
  chatConversationIdPathParamsSchema,
  updateChatConversationRequestBodySchema
} from "@meadtools/api-contract/chat";
import type { UpdateChatConversationRequestBody } from "@meadtools/api-contract/contracts";
import { ChatAccessBoundary } from "@/chat/access-boundary";
import { usePhotosEnabled } from "@/chat/use-photos-enabled";
import { startNewConversation } from "@/chat/conversation-list";
import { takeFirstMessage } from "@/chat/first-message";
import { useSplitLayout } from "@/layout/split-layout";
import {
  citationWebUrl,
  conversationMessages,
  privateChatUnavailable
} from "@/chat/conversation-data";
import { CalculatorScreen } from "@/components/calculator-ui";
import { useIsOnline } from "@/hooks/useIsOnline";
import { useThemeColors } from "@/hooks/useThemeColors";
import { StockCard, StockText } from "@/inventory/stock-ui";
import { useApiClient, useSession } from "@/providers/app-providers";

export default function ConversationScreen() {
  const { conversationId } = useLocalSearchParams<{ conversationId: string }>();
  const { session } = useSession();
  const { t } = useTranslation();
  if (
    !chatConversationIdPathParamsSchema.safeParse({ conversationId }).success
  ) {
    return (
      <CalculatorScreen>
        <StockText kind="error">{t("mobileChat.threadUnavailable")}</StockText>
      </CalculatorScreen>
    );
  }
  return session ? (
    <ChatAccessBoundary
      key={`${session.id}:${conversationId}`}
      userId={session.id}
    >
      <Conversation userId={session.id} conversationId={conversationId} />
    </ChatAccessBoundary>
  ) : null;
}

function Conversation({
  userId,
  conversationId
}: {
  userId: number;
  conversationId: string;
}) {
  const api = useApiClient();
  const client = useQueryClient();
  const online = useIsOnline();
  const { colors } = useThemeColors();
  const styles = useChatStyles();
  const scrollRef = useRef<ScrollView>(null);
  const followLatest = useRef(true);
  const { t } = useTranslation();
  const [title, setTitle] = useState<string | null>(null);
  const [titleInvalid, setTitleInvalid] = useState(false);
  const titleInput = useRef<TextInput>(null);
  const renaming = title !== null;
  // Focus after the action menu has closed: on Android, autoFocus loses focus to the closing menu.
  useEffect(() => {
    if (!renaming) return;
    const timer = setTimeout(() => titleInput.current?.focus(), 300);
    return () => clearTimeout(timer);
  }, [renaming]);
  const threadKey = ["chat-thread", userId, conversationId] as const;
  const thread = useInfiniteQuery({
    queryKey: threadKey,
    queryFn: ({ pageParam }) =>
      api.getChatThread(conversationId, {
        beforeSequence: pageParam,
        limit: 30
      }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => page.nextBeforeSequence ?? undefined,
    retry: false
  });
  const update = useMutation({
    retry: false,
    mutationFn: (input: UpdateChatConversationRequestBody) =>
      api.updateChatConversation(conversationId, input),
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
      await client.invalidateQueries({
        queryKey: ["chat-conversations", userId]
      });
      // Back to the list on phones, or to a new conversation beside the list.
      router.back();
    }
  });
  const turn = useChatTurn(userId, conversationId);
  const split = useSplitLayout().mode === "split";
  // A conversation started on the new-conversation screen arrives with its
  // first message waiting; send it once.
  const firstMessageTaken = useRef(false);
  useEffect(() => {
    if (firstMessageTaken.current) return;
    firstMessageTaken.current = true;
    const first = takeFirstMessage(conversationId);
    if (first) {
      followLatest.current = true;
      void turn.send(first.message, first.photo);
    }
  });
  const credits = useQuery({
    queryKey: ["account-credits", userId],
    queryFn: () => api.getCreditBalance(),
    retry: false
  });
  const photosEnabled = usePhotosEnabled(userId);
  const busy = update.isPending || remove.isPending || turn.busy;
  const unavailable =
    turn.accessLost ||
    privateChatUnavailable(thread.error) ||
    privateChatUnavailable(update.error) ||
    privateChatUnavailable(remove.error);
  const current = unavailable ? undefined : thread.data?.pages[0]?.conversation;
  const messages = unavailable
    ? []
    : conversationMessages(thread.data?.pages ?? []);
  const hasPending = messages.some(
    (message) => message.role === "user" && message.status === "pending"
  );
  const disabled =
    !online ||
    busy ||
    thread.isError ||
    thread.isFetching ||
    hasPending ||
    Boolean(turn.turn);
  const retryId = latestRetryableUserMessageId(messages);
  const retryMessage = messages.find((message) => message.id === retryId);
  const progress = chatProgress(
    turn.turn?.tools ?? [],
    Boolean(turn.turn?.preview)
  );
  const progressKey =
    progress.phase === "working"
      ? progress.toolName === "read_photo"
        ? "chatbotTest.progressPhoto"
        : "mobileChat.progressWorking"
      : `mobileChat.progress${progress.phase[0].toUpperCase()}${progress.phase.slice(1)}`;

  function saveTitle() {
    const parsed = updateChatConversationRequestBodySchema.safeParse({ title });
    setTitleInvalid(!parsed.success);
    if (!parsed.success || disabled) return;
    Keyboard.dismiss();
    update.mutate(parsed.data);
  }
  function confirmDelete() {
    if (disabled) return;
    Alert.alert(
      t("mobileChat.deleteTitle"),
      t("mobileChat.deleteDescription"),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("mobileChat.delete"),
          style: "destructive",
          onPress: () => remove.mutate()
        }
      ]
    );
  }
  function showLatest() {
    // Wait a frame: Android ignores a scroll requested before the new content is laid out natively.
    requestAnimationFrame(() => {
      if (followLatest.current)
        scrollRef.current?.scrollToEnd({ animated: false });
    });
  }
  const canSend =
    !disabled &&
    !turn.draftPhoto.preparing &&
    Boolean(turn.draft.trim() || turn.draftPhoto.photo);
  function send() {
    if (!canSend) return;
    followLatest.current = true;
    void turn.send(turn.draft, turn.draftPhoto.photo);
  }
  const lowCredits =
    credits.data &&
    credits.data.availableCredits < CHAT_TURN_PREAUTHORIZATION_CREDITS;
  const composer = current ? (
    current.state === "active" ? (
      <ChatComposer
        label={t("mobileChat.messageLabel")}
        placeholder={t("mobileChat.messagePlaceholder")}
        value={turn.draft}
        onChangeText={turn.setDraft}
        editable
        sending={turn.turn?.phase === "sending"}
        canSend={canSend}
        photo={turn.draftPhoto}
        photosEnabled={photosEnabled}
        onSend={send}
        onStop={turn.stop}
        sendLabel={t("mobileChat.send")}
        stopLabel={t("chatbotTest.stopStreaming")}
        hint={
          credits.data
            ? t("mobileChat.creditBalance", {
                count: credits.data.availableCredits
              })
            : undefined
        }
      >
        {!online ? <ChatNotice text={t("mobileChat.onlineRequired")} /> : null}
        {turn.errorKey ? (
          <ChatNotice kind="error" text={t(turn.errorKey)} />
        ) : null}
        {lowCredits ? (
          <ChatNotice text={t("mobileChat.creditWarning")} />
        ) : null}
      </ChatComposer>
    ) : (
      <View style={styles.composer}>
        <ChatNotice text={t("mobileChat.archivedReadOnly")}>
          <ChatPill
            icon={{ ios: "arrow.uturn.backward", android: "unarchive" }}
            label={t("mobileChat.restore")}
            disabled={disabled}
            onPress={() => update.mutate({ state: "active" })}
          />
        </ChatNotice>
      </View>
    )
  ) : null;
  const refresh = () => {
    update.reset();
    remove.reset();
    void turn.checkDelivery();
  };
  const headerTitle = current
    ? current.title || t("mobileChat.untitled")
    : t("mobileChat.conversation");
  return (
    <>
      <Stack.Screen
        options={{
          title: headerTitle,
          headerRight: current
            ? () => (
                <View style={styles.headerActions}>
                  {split ? null : (
                    <ChatIconButton
                      label={t("mobileChat.newConversation")}
                      icon={{
                        ios: "square.and.pencil",
                        android: "edit_square"
                      }}
                      disabled={turn.busy}
                      onPress={startNewConversation}
                    />
                  )}
                  <ChatIconButton
                    label={t("credits.refresh")}
                    icon={{ ios: "arrow.clockwise", android: "refresh" }}
                    disabled={thread.isFetching || busy}
                    onPress={refresh}
                  />
                  <MenuSheet
                    title={headerTitle}
                    accessibilityLabel={t("mobileChat.conversationActions")}
                    disabled={disabled}
                    style={styles.iconButton}
                    trigger={
                      <AppSymbol
                        name={{ ios: "ellipsis", android: "more_vert" }}
                        size={20}
                        tintColor={disabled ? colors.textMuted : colors.text}
                      />
                    }
                    actions={[
                      {
                        label: t("mobileChat.rename"),
                        onPress: () => {
                          followLatest.current = false;
                          scrollRef.current?.scrollTo({ y: 0, animated: true });
                          setTitle(current.title);
                          setTitleInvalid(false);
                          update.reset();
                        }
                      },
                      {
                        label: t(
                          current.state === "active"
                            ? "mobileChat.archive"
                            : "mobileChat.restore"
                        ),
                        onPress: () =>
                          update.mutate({
                            state:
                              current.state === "active" ? "archived" : "active"
                          })
                      },
                      {
                        label: t("mobileChat.delete"),
                        destructive: true,
                        onPress: confirmDelete
                      }
                    ]}
                  />
                </View>
              )
            : undefined
        }}
      />
      <ChatThreadLayout
        scrollRef={scrollRef}
        composer={composer}
        onUserScroll={({ nativeEvent: e }) => {
          followLatest.current =
            e.contentSize.height -
              e.layoutMeasurement.height -
              e.contentOffset.y <
            100;
        }}
        onContentSizeChange={showLatest}
        onLayout={showLatest}
      >
        {thread.isPending ? (
          <ActivityIndicator
            accessibilityLabel={t("mobileChat.loadingThread")}
            color={colors.accent}
          />
        ) : null}
        {thread.isError || unavailable ? (
          <ChatNotice
            kind="error"
            text={t(
              unavailable
                ? "mobileChat.threadUnavailable"
                : "mobileChat.threadError"
            )}
          >
            {!unavailable ? (
              <ChatPill
                icon={{ ios: "arrow.clockwise", android: "refresh" }}
                label={t("credits.refresh")}
                disabled={thread.isFetching || busy}
                onPress={refresh}
              />
            ) : null}
          </ChatNotice>
        ) : null}
        {current ? (
          <>
            {title !== null ? (
              <StockCard>
                <TextField
                  accessibilityLabel={t("mobileChat.titleLabel")}
                  value={title}
                  maxLength={160}
                  onChangeText={(value) => {
                    setTitle(value);
                    setTitleInvalid(false);
                  }}
                  returnKeyType="done"
                  onSubmitEditing={saveTitle}
                  editable={!busy}
                  ref={titleInput}
                />
                {titleInvalid ? (
                  <StockText kind="error">
                    {t("mobileChat.titleRequired")}
                  </StockText>
                ) : null}
                <View style={styles.composerActions}>
                  <ChatAction
                    label={t("cancel")}
                    disabled={busy}
                    onPress={() => {
                      setTitle(null);
                      setTitleInvalid(false);
                      Keyboard.dismiss();
                    }}
                  />
                  <Button
                    label={t("mobileChat.saveTitle")}
                    primary
                    disabled={disabled}
                    onPress={saveTitle}
                  />
                </View>
              </StockCard>
            ) : null}
            {update.isError ? (
              <ChatNotice kind="error" text={t("mobileChat.updateError")} />
            ) : null}
            {remove.isError ? (
              <ChatNotice kind="error" text={t("mobileChat.deleteError")} />
            ) : null}
            {thread.hasNextPage ? (
              <ChatPill
                icon={{ ios: "arrow.up", android: "arrow_upward" }}
                label={t("mobileChat.loadOlder")}
                disabled={thread.isFetching || busy}
                onPress={() => {
                  followLatest.current = false;
                  void thread.fetchNextPage();
                }}
              />
            ) : null}
            {!messages.length && !turn.turn ? (
              <ChatEmptyState
                title={t("chatbotTest.emptyStateTitle")}
                body={t("chatbotTest.emptyState")}
                context={t("chatbotTest.emptyStateContext")}
              />
            ) : null}
            {messages.map((message, index) => {
              const user = message.role === "user";
              const status =
                message.status !== "complete" ? (
                  <Text
                    style={[
                      styles.statusText,
                      message.status === "failed" && styles.errorText
                    ]}
                  >
                    {t(`mobileChat.messageStatus.${message.status}`)}
                  </Text>
                ) : null;
              const sentPhoto = message.clientMessageId
                ? turn.sentPhotos[message.clientMessageId]
                : undefined;
              // Only a photo sent from this screen can be sent again; the server doesn't keep one that failed.
              const photoGone =
                message.photo?.status === "not_saved" && !sentPhoto;
              const retry =
                message.id === retryId && retryMessage ? (
                  photoGone ? (
                    <Text style={styles.statusText}>
                      {t("chatbotTest.photo.sendAgain")}
                    </Text>
                  ) : (
                    <ChatPill
                      icon={{
                        ios: "arrow.counterclockwise",
                        android: "refresh"
                      }}
                      label={t("chatbotTest.retry")}
                      disabled={disabled}
                      onPress={() => {
                        followLatest.current = true;
                        void turn.send(retryMessage.content, sentPhoto);
                      }}
                    />
                  )
                ) : null;
              const citations = message.citations
                .map((citation, index) => {
                  const url = citationWebUrl(citation.url);
                  return url ? (
                    <ChatCitation
                      key={`${index}:${url}`}
                      title={citation.title || url}
                      url={url}
                    />
                  ) : null;
                })
                .filter(Boolean);
              // An answer's cards belong to the message it replied to.
              const askedId = user
                ? null
                : messages[index - 1]?.clientMessageId;
              const offer = askedId ? turn.offers[askedId] : undefined;
              const latest = index === messages.length - 1 && !turn.turn;
              return (
                <Fragment key={message.id}>
                  <ChatMessage
                    user={user}
                    label={t(user ? "mobileChat.you" : "mobileChat.assistant")}
                    content={message.content}
                    media={
                      message.photo || sentPhoto ? (
                        <ChatMessagePhoto
                          saved={message.photo}
                          sent={sentPhoto}
                        />
                      ) : undefined
                    }
                    footer={
                      status || retry || citations.length ? (
                        <>
                          {citations}
                          {status}
                          {retry}
                        </>
                      ) : undefined
                    }
                  />
                  {offer?.photoChecks.length && latest ? (
                    <ChatPhotoCheckCard
                      checks={offer.photoChecks}
                      disabled={disabled}
                      onSend={(text) => {
                        followLatest.current = true;
                        void turn.send(text);
                      }}
                    />
                  ) : null}
                  {offer?.brewAction && askedId ? (
                    <ChatBrewActionCard
                      userId={userId}
                      proposal={offer.brewAction}
                      entryId={askedId}
                      disabled={!online}
                    />
                  ) : null}
                </Fragment>
              );
            })}
            {thread.data?.pages[0]?.latestDraft ? (
              <ChatRecipeDraftCard
                conversationId={conversationId}
                snapshot={thread.data.pages[0].latestDraft}
                disabled={disabled}
              />
            ) : null}
            {hasPending && !turn.busy && !turn.turn ? (
              <ChatNotice text={t("mobileChat.serverPending")}>
                <ChatPill
                  icon={{ ios: "arrow.clockwise", android: "refresh" }}
                  label={t("credits.refresh")}
                  disabled={thread.isFetching || busy}
                  onPress={refresh}
                />
              </ChatNotice>
            ) : null}
            {turn.turn &&
            !messages.some(
              (message) =>
                message.clientMessageId ===
                turn.turn?.submission.clientMessageId
            ) ? (
              <ChatMessage
                user
                label={t("mobileChat.you")}
                content={turn.turn.submission.message}
                media={
                  turn.turn.submission.photo ? (
                    <ChatMessagePhoto sent={turn.turn.submission.photo} />
                  ) : undefined
                }
              />
            ) : null}
            {turn.turn?.phase === "sending" ? (
              <>
                <ChatMessage
                  preview
                  label={t("mobileChat.assistant")}
                  content={turn.turn.preview}
                />
                <ChatTyping label={t(progressKey)} />
              </>
            ) : turn.turn ? (
              <ChatNotice text={t("mobileChat.deliveryUnknown")}>
                <ChatPill
                  icon={{ ios: "arrow.clockwise", android: "refresh" }}
                  label={t("mobileChat.checkDelivery")}
                  disabled={!online || turn.checking}
                  onPress={() => {
                    void turn.checkDelivery();
                  }}
                />
                {turn.turn.canRetrySame ? (
                  <ChatPill
                    icon={{ ios: "arrow.counterclockwise", android: "replay" }}
                    label={t("mobileChat.retrySameMessage")}
                    disabled={!online || turn.checking}
                    onPress={turn.retrySame}
                  />
                ) : null}
              </ChatNotice>
            ) : null}
          </>
        ) : null}
      </ChatThreadLayout>
    </>
  );
}
