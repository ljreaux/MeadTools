import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type ScrollViewProps
} from "react-native";
import { SafeAreaView as NativeSafeAreaView } from "react-native-screens/experimental";
import { Image } from "expo-image";
import type { SymbolViewProps } from "expo-symbols";
import { AppSymbol } from "@/components/app-symbol";
import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";
import { useTranslation } from "react-i18next";
import { Pressable } from "@/components/pressable";
import { CommentMarkdown } from "@/recipes/comment-markdown-view";
import { MenuSheet } from "@/recipes/line-menu";
import { PINNED_TEXT_MAX_SCALE } from "@/recipes/builder-ui";
import { photoDataUri } from "./message-photo";
import type { ChatPhotoDraft } from "./use-chat-photo";
import { citationWebUrl } from "./conversation-data";
import { useThemeColors } from "@/hooks/useThemeColors";
import {
  useContentWidth,
  useScrollContentWidth
} from "@/layout/use-content-width";

type SymbolName = SymbolViewProps["name"];

/** Quiet secondary actions retain a full native touch target. */
export function ChatAction({
  label,
  onPress,
  disabled,
  children
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  children?: ReactNode;
}) {
  const styles = useChatStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        (pressed || disabled) && styles.dim
      ]}
    >
      {children ?? <Text style={styles.actionText}>{label}</Text>}
    </Pressable>
  );
}

/** Header and toolbar icon button with a 44 pt target. */
export function ChatIconButton({
  label,
  icon,
  onPress,
  disabled
}: {
  label: string;
  icon: SymbolName;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useThemeColors();
  const styles = useChatStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={4}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        (pressed || disabled) && styles.dim
      ]}
    >
      <AppSymbol name={icon} size={20} tintColor={colors.text} />
    </Pressable>
  );
}

/** Small rounded action shown inline in the thread, such as "Load older". */
export function ChatPill({
  label,
  icon,
  onPress,
  disabled
}: {
  label: string;
  icon?: SymbolName;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useThemeColors();
  const styles = useChatStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        (pressed || disabled) && styles.dim
      ]}
    >
      {icon ? (
        <AppSymbol name={icon} size={14} tintColor={colors.text} />
      ) : null}
      <Text style={styles.pillText}>{label}</Text>
    </Pressable>
  );
}

export function ChatMessage({
  label,
  content,
  user = false,
  preview = false,
  media,
  footer,
  children
}: {
  label: string;
  content: string;
  user?: boolean;
  preview?: boolean;
  /** Shown above the bubble, such as the photo sent with a message. */
  media?: ReactNode;
  /** Status text or actions under the bubble. */
  footer?: ReactNode;
  children?: ReactNode;
}) {
  const styles = useChatStyles();
  const { t } = useTranslation();
  if (!content && !media && !children && !footer) return null;
  return (
    <View
      accessible={false}
      style={[styles.messageRow, user && styles.userRow]}
    >
      {media}
      {content ? (
        <View
          accessibilityLabel={label}
          style={[
            styles.bubble,
            user ? styles.userBubble : styles.assistantBubble
          ]}
        >
          {user || preview ? (
            <Text
              selectable
              style={[styles.messageText, user && styles.userText]}
            >
              {content}
            </Text>
          ) : (
            <CommentMarkdown
              text={content}
              selectable
              textStyle={styles.messageText}
              resolveLink={citationWebUrl}
              onLink={(url) => {
                void Linking.openURL(url).catch(() =>
                  Alert.alert(t("mobileChat.citationError"))
                );
              }}
            />
          )}
        </View>
      ) : null}
      {children}
      {footer ? (
        <View style={[styles.messageFooter, user && styles.userRow]}>
          {footer}
        </View>
      ) : null}
    </View>
  );
}

export function ChatCitation({ title, url }: { title: string; url: string }) {
  const { colors } = useThemeColors();
  const styles = useChatStyles();
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={title}
      style={({ pressed }) => [styles.citation, pressed && styles.dim]}
      onPress={() => {
        void Linking.openURL(url).catch(() =>
          Alert.alert(t("mobileChat.citationError"))
        );
      }}
    >
      <AppSymbol
        name={{ ios: "link", android: "link" }}
        size={12}
        tintColor={colors.textMuted}
      />
      <Text numberOfLines={1} style={styles.citationText}>
        {title}
      </Text>
    </Pressable>
  );
}

/** The assistant's "thinking" row, like the web progress marker. */
export function ChatTyping({ label }: { label: string }) {
  const { colors } = useThemeColors();
  const styles = useChatStyles();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={styles.typing}
    >
      <ActivityIndicator size="small" color={colors.textMuted} />
      <Text style={styles.typingText}>{label}</Text>
    </View>
  );
}

export function ChatNotice({
  text,
  kind = "muted",
  children
}: {
  text: string;
  kind?: "muted" | "error";
  children?: ReactNode;
}) {
  const styles = useChatStyles();
  return (
    <View
      accessibilityRole={kind === "error" ? "alert" : undefined}
      style={[styles.notice, kind === "error" && styles.noticeError]}
    >
      <Text style={[styles.noticeText, kind === "error" && styles.errorText]}>
        {text}
      </Text>
      {children ? <View style={styles.noticeActions}>{children}</View> : null}
    </View>
  );
}

export function ChatEmptyState({
  title,
  body,
  context,
  children
}: {
  title: string;
  body?: string;
  context?: string;
  children?: ReactNode;
}) {
  const { colors } = useThemeColors();
  const styles = useChatStyles();
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <AppSymbol
          name={{ ios: "bubble.left.and.text.bubble.right", android: "forum" }}
          size={28}
          tintColor={colors.text}
        />
      </View>
      <Text accessibilityRole="header" style={styles.emptyTitle}>
        {title}
      </Text>
      {body ? <Text style={styles.emptyBody}>{body}</Text> : null}
      {context ? <Text style={styles.emptyContext}>{context}</Text> : null}
      {children}
    </View>
  );
}

/** Rounded message field with an inline circular send or stop button. */
export function ChatComposer({
  value,
  onChangeText,
  onSend,
  onStop,
  sending,
  canSend,
  editable,
  label,
  placeholder,
  sendLabel,
  stopLabel,
  hint,
  photo,
  photosEnabled = false,
  children
}: {
  value: string;
  onChangeText: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  sending: boolean;
  canSend: boolean;
  editable: boolean;
  label: string;
  placeholder: string;
  sendLabel: string;
  stopLabel: string;
  hint?: string;
  children?: ReactNode;
  photo: ChatPhotoDraft;
  /** Whether the server accepts photos. A photo already attached can still be removed. */
  photosEnabled?: boolean;
}) {
  const { colors } = useThemeColors();
  const styles = useChatStyles();
  const widthStyle = useContentWidth();
  const { t } = useTranslation();
  const active = sending || canSend;
  // Opening the camera or library leaves the app, which would end a reply in progress.
  const attachDisabled = sending || !editable || photo.preparing;
  // The bar and its top border span the window; its controls keep the thread's width.
  return (
    <View style={styles.composer}>
      <View style={[styles.composerColumn, widthStyle]}>
        {children}
        {photo.errorKey ? (
          <ChatNotice kind="error" text={t(photo.errorKey)} />
        ) : null}
        {photo.photo || photo.preparing ? (
          <View style={styles.composerPhoto}>
            {photo.photo ? (
              <Image
                accessible
                accessibilityLabel={t("chatbotTest.photo.preview")}
                source={{ uri: photoDataUri(photo.photo) }}
                style={styles.composerThumbnail}
                contentFit="cover"
                cachePolicy="none"
              />
            ) : (
              <ActivityIndicator color={colors.textMuted} />
            )}
            <Text style={styles.composerPhotoText}>
              {t(
                photo.photo && !photo.preparing
                  ? "chatbotTest.photo.help"
                  : "chatbotTest.photo.preparing"
              )}
            </Text>
            {photo.photo ? (
              <ChatIconButton
                label={t("chatbotTest.photo.remove")}
                icon={{ ios: "xmark.circle.fill", android: "cancel" }}
                disabled={!editable || photo.preparing}
                onPress={photo.remove}
              />
            ) : null}
          </View>
        ) : null}
        <View
          style={[
            styles.composerField,
            photosEnabled && styles.composerFieldWithPhoto
          ]}
        >
          {photosEnabled ? (
            <MenuSheet
              title={t("chatbotTest.photo.attach")}
              accessibilityLabel={t("chatbotTest.photo.attach")}
              disabled={attachDisabled}
              style={[styles.attachButton, attachDisabled && styles.dim]}
              trigger={
                <AppSymbol
                  name={{
                    ios: "photo.badge.plus",
                    android: "add_photo_alternate"
                  }}
                  size={20}
                  tintColor={colors.text}
                />
              }
              actions={[
                {
                  label: t("mobileBrews.photos.takePhoto"),
                  onPress: () => {
                    void photo.pick("camera");
                  }
                },
                {
                  label: t("mobileBrews.photos.choosePhoto"),
                  onPress: () => {
                    void photo.pick("library");
                  }
                }
              ]}
            />
          ) : null}
          <TextInput
            accessibilityLabel={label}
            placeholder={placeholder}
            placeholderTextColor={colors.placeholder}
            multiline
            maxLength={4_000}
            value={value}
            onChangeText={onChangeText}
            editable={editable}
            maxFontSizeMultiplier={PINNED_TEXT_MAX_SCALE}
            style={styles.composerInput}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={sending ? stopLabel : sendLabel}
            accessibilityState={{ disabled: !active }}
            disabled={!active}
            hitSlop={6}
            onPress={sending ? onStop : onSend}
            style={({ pressed }) => [
              styles.sendButton,
              !active && styles.sendDisabled,
              pressed && styles.dim
            ]}
          >
            <AppSymbol
              name={
                sending
                  ? { ios: "stop.fill", android: "stop" }
                  : { ios: "arrow.up", android: "arrow_upward" }
              }
              size={sending ? 14 : 18}
              weight="bold"
              tintColor={active ? colors.onAccent : colors.textMuted}
            />
          </Pressable>
        </View>
        {hint ? (
          <Text
            maxFontSizeMultiplier={PINNED_TEXT_MAX_SCALE}
            style={styles.composerHint}
          >
            {hint}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Room for the keyboard under a pinned composer. Measures where the screen
 * sits in the window (below the header, above the tabs) so the padding only
 * covers the part the keyboard hides.
 */
function useKeyboardInset() {
  const containerRef = useRef<View>(null);
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const ios = process.env.EXPO_OS === "ios";
    const show = Keyboard.addListener(
      ios ? "keyboardWillShow" : "keyboardDidShow",
      (event) => {
        containerRef.current?.measureInWindow((_x, y, _width, height) => {
          setInset(Math.max(0, y + height - event.endCoordinates.screenY));
        });
      }
    );
    const hide = Keyboard.addListener(
      ios ? "keyboardWillHide" : "keyboardDidHide",
      () => setInset(0)
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return { containerRef, inset };
}

/** Message list with a composer pinned above the tabs and the keyboard. */
export function ChatThreadLayout({
  children,
  composer,
  scrollRef,
  onUserScroll,
  onContentSizeChange,
  onLayout
}: {
  children: ReactNode;
  composer?: ReactNode;
  scrollRef?: Ref<ScrollView>;
  /** Called when a drag or its momentum ends; layout-driven scroll events are ignored. */
  onUserScroll?: ScrollViewProps["onScrollEndDrag"];
  onContentSizeChange?: ScrollViewProps["onContentSizeChange"];
  /** Called when the visible list area changes size, such as when the keyboard opens. */
  onLayout?: ScrollViewProps["onLayout"];
}) {
  const styles = useChatStyles();
  const contentWidth = useScrollContentWidth("readable", spacing.lg);
  const { containerRef, inset } = useKeyboardInset();
  const content = (
    <View ref={containerRef} style={[styles.screen, { paddingBottom: inset }]}>
      <ScrollView
        ref={scrollRef}
        style={styles.screen}
        contentContainerStyle={[styles.thread, contentWidth.style]}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        onScrollEndDrag={onUserScroll}
        onMomentumScrollEnd={onUserScroll}
        onContentSizeChange={onContentSizeChange}
        onLayout={(event) => {
          contentWidth.onLayout(event);
          onLayout?.(event);
        }}
      >
        {children}
      </ScrollView>
      {composer}
    </View>
  );
  // Native tabs overlay content on iOS; the pinned composer needs the tab bar inset.
  return process.env.EXPO_OS === "ios" ? (
    <NativeSafeAreaView edges={{ bottom: true }} style={styles.screen}>
      {content}
    </NativeSafeAreaView>
  ) : (
    content
  );
}

export function useChatStyles() {
  return createStyles(
    useThemeColors().colors,
    useWindowDimensions().fontScale >= 1.35
  );
}
function createStyles(colors: typeof colorThemes.light, largeText: boolean) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    thread: {
      flexGrow: 1,
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
      paddingBottom: spacing.xl
    },
    toolbar: {
      flexDirection: largeText ? "column" : "row",
      alignItems: largeText ? "stretch" : "center",
      gap: spacing.sm
    },
    headerActions: { flexDirection: "row", alignItems: "center" },
    title: {
      flex: largeText ? undefined : 1,
      color: colors.text,
      fontSize: typography.size.action,
      fontWeight: typography.weight.bold
    },
    action: {
      minWidth: 44,
      minHeight: 44,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: spacing.sm
    },
    actionText: {
      color: colors.text,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold
    },
    iconButton: {
      width: 44,
      height: 44,
      justifyContent: "center",
      alignItems: "center"
    },
    dim: { opacity: 0.5 },
    section: { gap: spacing.sm },
    balance: {
      color: colors.text,
      fontWeight: typography.weight.bold,
      fontSize: typography.size.title + 8,
      fontVariant: ["tabular-nums"]
    },
    caption: { color: colors.textMuted, fontSize: typography.size.caption },
    search: { flex: largeText ? undefined : 1, minWidth: 0 },
    pill: {
      alignSelf: "center",
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.xs,
      minHeight: 36,
      paddingHorizontal: spacing.md,
      borderRadius: radii.round,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface
    },
    pillText: {
      color: colors.text,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.medium
    },
    messageRow: { alignItems: "flex-start", gap: spacing.xs, maxWidth: "100%" },
    userRow: { alignItems: "flex-end" },
    bubble: {
      maxWidth: "88%",
      borderRadius: 18,
      paddingHorizontal: spacing.md + 2,
      paddingVertical: spacing.sm + 2,
      gap: spacing.sm
    },
    userBubble: { backgroundColor: colors.accent, borderBottomRightRadius: 6 },
    // Full width gives Markdown (wide tables in horizontal scroll views) a definite width to measure against.
    assistantBubble: {
      alignSelf: "stretch",
      maxWidth: "100%",
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderBottomLeftRadius: 6
    },
    messageText: {
      color: colors.text,
      fontSize: typography.size.body,
      lineHeight: 23
    },
    userText: { color: colors.onAccent },
    messageFooter: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: spacing.sm,
      paddingHorizontal: spacing.xs,
      maxWidth: "88%"
    },
    statusText: { color: colors.textMuted, fontSize: 13 },
    errorText: { color: colors.error },
    citation: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.xs,
      maxWidth: 260,
      minHeight: 32,
      paddingHorizontal: spacing.sm + 2,
      borderRadius: radii.round,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.surface
    },
    citationText: { flexShrink: 1, color: colors.text, fontSize: 13 },
    typing: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingHorizontal: spacing.xs,
      minHeight: 28
    },
    typingText: {
      color: colors.textMuted,
      fontSize: typography.size.caption,
      fontStyle: "italic"
    },
    notice: {
      gap: spacing.sm,
      borderRadius: radii.lg,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border
    },
    noticeActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
      alignItems: "center"
    },
    noticeError: { borderColor: colors.error },
    noticeText: {
      color: colors.textMuted,
      fontSize: typography.size.caption,
      lineHeight: 19
    },
    composerColumn: { gap: spacing.xs },
    composer: {
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
      paddingBottom: spacing.sm,
      backgroundColor: colors.background,
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth
    },
    composerField: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: spacing.xs,
      minHeight: 46,
      paddingLeft: spacing.lg,
      paddingRight: 5,
      paddingVertical: 5,
      borderRadius: 23,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface
    },
    composerFieldWithPhoto: { paddingLeft: spacing.xs },
    attachButton: {
      width: 38,
      height: 34,
      alignItems: "center",
      justifyContent: "center"
    },
    composerPhoto: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      minHeight: 56
    },
    composerThumbnail: {
      width: 56,
      height: 56,
      borderRadius: radii.md,
      backgroundColor: colors.surface
    },
    composerPhotoText: { flex: 1, color: colors.textMuted, fontSize: 13 },
    offerCard: {
      gap: spacing.sm,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: spacing.md,
      width: "100%",
      maxWidth: 440,
      alignSelf: "flex-start"
    },
    offerTitle: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    offerField: { gap: spacing.xs },
    offerLabel: {
      color: colors.text,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold
    },
    offerRow: {
      flexDirection: largeText ? "column" : "row",
      gap: largeText ? 2 : spacing.md
    },
    offerRowLabel: {
      width: largeText ? undefined : 92,
      color: colors.textMuted,
      fontSize: typography.size.caption
    },
    offerRowValue: {
      flex: largeText ? undefined : 1,
      color: colors.text,
      fontSize: typography.size.caption
    },
    composerInput: {
      flex: 1,
      color: colors.text,
      fontSize: typography.size.body,
      maxHeight: 140,
      paddingTop: 8,
      paddingBottom: 8,
      textAlignVertical: "top"
    },
    sendButton: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.accent
    },
    sendDisabled: { backgroundColor: colors.surfaceRaised, opacity: 0.35 },
    composerHint: {
      color: colors.textMuted,
      fontSize: 12,
      textAlign: "center"
    },
    composerActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
      alignItems: "center",
      justifyContent: "space-between"
    },
    listRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      minHeight: 64,
      paddingVertical: spacing.md
    },
    listIcon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.background
    },
    listText: { flex: 1, gap: 2, minWidth: 0 },
    listDivider: {
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth
    },
    // Beside a conversation on expanded windows, the open one is marked like a selected brew.
    listRowSelected: {
      backgroundColor: colors.surfaceRaised,
      borderRadius: radii.md,
      marginHorizontal: -spacing.sm,
      paddingHorizontal: spacing.sm
    },
    listTitle: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.medium
    },
    chevron: { color: colors.textMuted, fontSize: 22 },
    draftSummary: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: spacing.md
    },
    draftCard: {
      gap: spacing.sm,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: spacing.md,
      maxWidth: "88%",
      alignSelf: "flex-start"
    },
    draftHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm
    },
    draftTitle: {
      flex: 1,
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    empty: {
      flexGrow: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.xxl
    },
    emptyIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surface,
      marginBottom: spacing.sm
    },
    emptyTitle: {
      color: colors.text,
      fontSize: 20,
      fontWeight: typography.weight.bold,
      textAlign: "center"
    },
    emptyBody: {
      color: colors.textMuted,
      fontSize: typography.size.body,
      lineHeight: 22,
      textAlign: "center",
      maxWidth: 340
    },
    emptyContext: {
      color: colors.textMuted,
      fontSize: 13,
      textAlign: "center",
      maxWidth: 320
    }
  });
}
