import {
  useInfiniteQuery,
  useMutation,
  useQueryClient
} from "@tanstack/react-query";
import { Image } from "expo-image";
import { useNavigation } from "expo-router";
import * as Crypto from "expo-crypto";
import { usePreventRemove } from "expo-router/react-navigation";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { useTranslation } from "react-i18next";

import type { RecipeCommentListItemResponse } from "@meadtools/api-contract/contracts";
import { radii, spacing, typography } from "@meadtools/design-tokens";

import { TextField } from "@/components/text-field";
import { Button } from "@/components/button";
import { openSignIn } from "@/account/account-required";
import { isConnectionError } from "@/api/errors";
import { Segmented } from "@/components/calculator-ui";
import { Pressable } from "@/components/pressable";
import { useRecipeStyles } from "@/components/recipe-view";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useApiClient, useSession } from "@/providers/app-providers";

import {
  formatComment,
  type CommentFormat,
  type Selection
} from "./comment-format";
import {
  CommentFormatToolbar,
  useFormatPlaceholders
} from "./comment-format-toolbar";
import { CommentMarkdown } from "./comment-markdown-view";
import {
  COMMENT_MAX_LENGTH,
  canReplyAtDepth,
  commentAuthorName,
  commentDraftProblem,
  commentEdited,
  recipeCommentsKey,
  type CommentOrder
} from "./recipe-comments";

const PAGE_SIZE = 20;
const ORDERS = ["asc", "desc"] as const;

type Comment = RecipeCommentListItemResponse;
type ReplyTarget = { id: string | null; set: (id: string | null) => void };
type DraftKind = "new" | "reply" | "edit";

/** The open comment boxes with unsent text, so nothing closes them without asking. */
const CommentDrafts = createContext<{
  report: (kind: DraftKind, unsent: boolean) => void;
  /** Runs `action`, asking first when it would drop unsent text of these kinds. */
  leave: (kinds: readonly DraftKind[], action: () => void) => void;
}>({ report: () => undefined, leave: (_kinds, action) => action() });

function useCommentDrafts() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const [unsent, setUnsent] = useState<Record<DraftKind, number>>({
    new: 0,
    reply: 0,
    edit: 0
  });
  const report = useCallback(
    (kind: DraftKind, added: boolean) =>
      setUnsent((counts) => ({
        ...counts,
        [kind]: counts[kind] + (added ? 1 : -1)
      })),
    []
  );
  const ask = (action: () => void) =>
    Alert.alert(
      t("mobileCommunity.comments.leaveTitle"),
      t("mobileCommunity.comments.leaveBody"),
      [
        { text: t("mobileRecipes.save.keepEditing"), style: "cancel" },
        {
          text: t("mobileRecipes.save.discard"),
          style: "destructive",
          onPress: action
        }
      ]
    );
  usePreventRemove(unsent.new + unsent.reply + unsent.edit > 0, ({ data }) =>
    ask(() => navigation.dispatch(data.action))
  );
  return {
    report,
    leave: (kinds: readonly DraftKind[], action: () => void) =>
      kinds.some((kind) => unsent[kind] > 0) ? ask(action) : action()
  };
}

/**
 * The web's recipe comments: oldest or newest first, more on request,
 * replies three levels deep, and the account's own comments to edit or
 * delete. Comments are Markdown. Moderation stays on the web.
 */
export function RecipeComments({ recipeId }: { recipeId: number }) {
  const { t } = useTranslation();
  const { colors, styles } = useRecipeStyles();
  const api = useApiClient();
  const { session } = useSession();
  const [open, setOpen] = useState(false);
  const [order, setOrder] = useState<CommentOrder>("asc");
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const reloadComments = useReloadComments(recipeId);
  const drafts = useCommentDrafts();
  const roots = useInfiniteQuery({
    queryKey: [...recipeCommentsKey(recipeId), "roots", order],
    queryFn: ({ pageParam }) =>
      api.listRecipeComments(recipeId, {
        limit: PAGE_SIZE,
        order,
        cursor: pageParam
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor
  });
  const comments = roots.data?.pages.flatMap((page) => page.data) ?? [];
  const total = roots.data?.pages[0]?.totalCount ?? 0;
  const reply: ReplyTarget = { id: replyingTo, set: setReplyingTo };

  return (
    <CommentDrafts value={drafts}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>
          {t("mobileCommunity.comments.title")}
        </Text>
        <Button
          expanded={open}
          label={
            open
              ? t("mobileCommunity.comments.hide")
              : total > 0
                ? t("mobileCommunity.comments.showCount", { count: total })
                : t("mobileCommunity.comments.show")
          }
          onPress={() => {
            // Opening the comments reads them again, so others' new comments show.
            if (!open) void reloadComments();
            drafts.leave(["new", "reply", "edit"], () => {
              setOpen((value) => !value);
              setReplyingTo(null);
            });
          }}
        />
        {open ? (
          <>
            <Segmented
              compact
              label={t("mobileCommunity.comments.sort")}
              onChange={(next) =>
                drafts.leave(["reply", "edit"], () => setOrder(next))
              }
              optionLabel={(option) =>
                t(
                  option === "asc"
                    ? "mobileCommunity.comments.oldest"
                    : "mobileCommunity.comments.newest"
                )
              }
              options={ORDERS}
              value={order}
            />
            {session ? (
              <CommentComposer
                kind="new"
                label={t("mobileCommunity.comments.new")}
                onSaved={reloadComments}
                submit={(text, id) =>
                  api.createRecipeComment(recipeId, { comment: text, id })
                }
                submitLabel={t("mobileCommunity.comments.post")}
              />
            ) : (
              <Button
                label={t("mobileGuest.signInToComment")}
                onPress={openSignIn}
              />
            )}
            {roots.isPending ? (
              <ActivityIndicator
                accessibilityLabel={t("mobileCommunity.comments.loading")}
                color={colors.accent}
              />
            ) : roots.isError ? (
              <>
                <Text style={styles.body}>
                  {t("mobileCommunity.comments.loadError")}
                </Text>
                <Button
                  label={t("mobileBrews.retry")}
                  onPress={() => void roots.refetch()}
                />
              </>
            ) : comments.length === 0 ? (
              <Text style={styles.muted}>
                {t("mobileCommunity.comments.empty")}
              </Text>
            ) : (
              comments.map((comment, index) => (
                <View
                  key={comment.id}
                  style={
                    index > 0
                      ? [
                          threadStyles.divider,
                          { borderTopColor: colors.border }
                        ]
                      : undefined
                  }
                >
                  <CommentRow
                    comment={comment}
                    depth={0}
                    order={order}
                    recipeId={recipeId}
                    reply={reply}
                  />
                </View>
              ))
            )}
            {roots.hasNextPage ? (
              <Button
                disabled={roots.isFetchingNextPage}
                label={t(
                  roots.isFetchingNextPage
                    ? "mobileCommunity.comments.loadingMore"
                    : "mobileCommunity.comments.loadMore"
                )}
                onPress={() => void roots.fetchNextPage()}
              />
            ) : null}
          </>
        ) : null}
      </View>
    </CommentDrafts>
  );
}

function CommentRow({
  recipeId,
  comment,
  depth,
  order,
  reply
}: {
  recipeId: number;
  comment: Comment;
  depth: number;
  order: CommentOrder;
  reply: ReplyTarget;
}) {
  const { t, i18n } = useTranslation();
  const { colors, styles } = useRecipeStyles();
  const api = useApiClient();
  const { session } = useSession();
  const reloadComments = useReloadComments(recipeId);
  const { leave } = use(CommentDrafts);
  const [showReplies, setShowReplies] = useState(false);
  const [editing, setEditing] = useState(false);
  const replies = useInfiniteQuery({
    queryKey: [...recipeCommentsKey(recipeId), "replies", comment.id, order],
    queryFn: ({ pageParam }) =>
      api.listRecipeCommentReplies(recipeId, comment.id, {
        limit: PAGE_SIZE,
        order,
        cursor: pageParam
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    enabled: showReplies
  });
  const remove = useMutation({
    mutationFn: () => api.deleteRecipeComment(comment.id),
    onSuccess: reloadComments
  });

  const name = commentAuthorName(comment, t("mobileCommunity.anonymous"));
  const deleted = Boolean(comment.deleted_at);
  const mine = !deleted && session?.id === comment.user_id;
  const canReply = session !== null && !deleted && canReplyAtDepth(depth);
  const replying = reply.id === comment.id;
  const posted = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(comment.created_at));
  const meta = [
    posted,
    commentEdited(comment) ? t("mobileCommunity.comments.edited") : null,
    deleted ? t("mobileCommunity.comments.deletedTag") : null
  ]
    .filter(Boolean)
    .join(" · ");
  const childReplies = replies.data?.pages.flatMap((page) => page.data) ?? [];

  const confirmDelete = () =>
    Alert.alert(
      t("mobileCommunity.comments.deleteTitle"),
      t("mobileCommunity.comments.deleteMessage"),
      [
        { style: "cancel", text: t("mobileCommunity.comments.cancel") },
        {
          onPress: () => remove.mutate(),
          style: "destructive",
          text: t("mobileCommunity.comments.delete")
        }
      ]
    );

  return (
    <View style={threadStyles.comment}>
      <View
        accessible
        accessibilityLabel={`${name}, ${meta}`}
        style={threadStyles.header}
      >
        <Avatar name={name} url={comment.author?.avatarUrl ?? null} />
        <View style={threadStyles.headerText}>
          <Text style={styles.heading}>{name}</Text>
          <Text style={[styles.caption, deleted && { color: colors.error }]}>
            {meta}
          </Text>
        </View>
      </View>
      {deleted ? (
        <Text style={[styles.muted, threadStyles.placeholder]}>
          {t("mobileCommunity.comments.deleted")}
        </Text>
      ) : editing ? (
        <CommentComposer
          initial={comment.comment}
          kind="edit"
          label={t("mobileCommunity.comments.editLabel")}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            reloadComments();
          }}
          submit={(text) => api.updateRecipeComment(comment.id, text)}
          submitLabel={t("mobileCommunity.comments.save")}
        />
      ) : (
        <CommentMarkdown text={comment.comment} />
      )}
      {!editing && (canReply || mine) ? (
        <View style={threadStyles.actions}>
          {canReply ? (
            <TextAction
              accessibilityLabel={t("mobileCommunity.comments.replyTo", {
                name
              })}
              expanded={replying}
              label={t("mobileCommunity.comments.reply")}
              onPress={() =>
                leave(["reply"], () => reply.set(replying ? null : comment.id))
              }
            />
          ) : null}
          {mine ? (
            <>
              <TextAction
                accessibilityLabel={t("mobileCommunity.comments.editYours")}
                label={t("mobileCommunity.comments.edit")}
                onPress={() =>
                  leave(replying ? ["reply"] : [], () => {
                    setEditing(true);
                    if (replying) reply.set(null);
                  })
                }
              />
              <TextAction
                accessibilityLabel={t("mobileCommunity.comments.deleteYours")}
                destructive
                disabled={remove.isPending}
                label={t(
                  remove.isPending
                    ? "mobileCommunity.comments.deleting"
                    : "mobileCommunity.comments.delete"
                )}
                onPress={confirmDelete}
              />
            </>
          ) : null}
        </View>
      ) : null}
      {remove.isError ? (
        <Text
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={[styles.body, { color: colors.error }]}
        >
          {t(
            isConnectionError(remove.error)
              ? "mobileCommunity.comments.offline"
              : "mobileCommunity.comments.deleteError"
          )}
        </Text>
      ) : null}
      {replying ? (
        <CommentComposer
          autoFocus
          kind="reply"
          label={t("mobileCommunity.comments.replyLabel", { name })}
          onCancel={() => reply.set(null)}
          onSaved={() => {
            reply.set(null);
            setShowReplies(true);
            reloadComments();
          }}
          submit={(text, id) =>
            api.createRecipeComment(recipeId, {
              comment: text,
              id,
              parentId: comment.id
            })
          }
          submitLabel={t("mobileCommunity.comments.reply")}
        />
      ) : null}
      {comment.reply_count > 0 ? (
        <TextAction
          expanded={showReplies}
          label={
            showReplies
              ? t("mobileCommunity.comments.hideReplies")
              : t("mobileCommunity.comments.showReplies", {
                  count: comment.reply_count
                })
          }
          onPress={() =>
            leave(showReplies ? ["reply", "edit"] : [], () =>
              setShowReplies((value) => !value)
            )
          }
        />
      ) : null}
      {showReplies ? (
        <View
          style={[threadStyles.replies, { borderLeftColor: colors.border }]}
        >
          {replies.isPending ? (
            <ActivityIndicator
              accessibilityLabel={t("mobileCommunity.comments.loadingReplies")}
              color={colors.accent}
            />
          ) : replies.isError ? (
            <TextAction
              label={t("mobileCommunity.comments.repliesError")}
              onPress={() => void replies.refetch()}
            />
          ) : (
            childReplies.map((child) => (
              <CommentRow
                comment={child}
                depth={depth + 1}
                key={child.id}
                order={order}
                recipeId={recipeId}
                reply={reply}
              />
            ))
          )}
          {replies.hasNextPage ? (
            <TextAction
              disabled={replies.isFetchingNextPage}
              label={t(
                replies.isFetchingNextPage
                  ? "mobileCommunity.comments.loadingMore"
                  : "mobileCommunity.comments.loadMoreReplies"
              )}
              onPress={() => void replies.fetchNextPage()}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * A Markdown comment box with the web's 2,000-character limit, a preview,
 * and the server's answer: cleared and closed once saved, kept on failure.
 */
function CommentComposer({
  kind,
  label,
  submitLabel,
  submit,
  onSaved,
  onCancel,
  initial = "",
  autoFocus = false
}: {
  kind: DraftKind;
  label: string;
  submitLabel: string;
  /** `id` stays the same until a save succeeds, so a retry never posts twice. */
  submit: (text: string, id: string) => Promise<unknown>;
  onSaved: () => void;
  onCancel?: () => void;
  initial?: string;
  autoFocus?: boolean;
}) {
  const { t } = useTranslation();
  const { styles } = useRecipeStyles();
  const { colors } = useThemeColors();
  const [text, setText] = useState(initial);
  const [mode, setMode] = useState<"write" | "preview">("write");
  const placeholders = useFormatPlaceholders();
  const input = useRef<TextInput>(null);
  const selection = useRef<Selection>({
    start: initial.length,
    end: initial.length
  });
  // Set only right after a toolbar button, so typing stays uncontrolled.
  const [placedSelection, setPlacedSelection] = useState<
    Selection | undefined
  >();
  const [commentId, setCommentId] = useState<string>(() => Crypto.randomUUID());
  const save = useMutation({
    mutationFn: (value: string) => submit(value, commentId),
    onSuccess: () => {
      setCommentId(Crypto.randomUUID());
      setText("");
      setMode("write");
      onSaved();
    }
  });
  const { report } = use(CommentDrafts);
  const unsent = text.trim() !== initial.trim();
  useEffect(() => {
    if (!unsent) return;
    report(kind, true);
    return () => report(kind, false);
  }, [kind, report, unsent]);
  const problem = commentDraftProblem(text);
  const length = text.trim().length;
  const over = problem === "tooLong";
  const applyFormat = (format: CommentFormat) => {
    const result = formatComment(format, text, selection.current, placeholders);
    setText(result.text);
    selection.current = result.selection;
    setPlacedSelection(result.selection);
    if (save.isError) save.reset();
    input.current?.focus();
  };

  return (
    <View style={threadStyles.composer}>
      <Segmented
        compact
        label={t("mobileCommunity.comments.mode")}
        onChange={setMode}
        optionLabel={(option) =>
          t(
            option === "write"
              ? "mobileCommunity.comments.write"
              : "mobileCommunity.comments.preview"
          )
        }
        options={["write", "preview"] as const}
        value={mode}
      />
      {mode === "write" ? (
        <CommentFormatToolbar
          disabled={save.isPending}
          onFormat={applyFormat}
        />
      ) : null}
      {mode === "write" ? (
        <TextField
          accessibilityHint={t("mobileCommunity.comments.markdownHint")}
          accessibilityLabel={label}
          autoFocus={autoFocus}
          editable={!save.isPending}
          multiline
          onChangeText={(value) => {
            setText(value);
            if (save.isError) save.reset();
          }}
          onSelectionChange={(event) => {
            selection.current = event.nativeEvent.selection;
            if (placedSelection) setPlacedSelection(undefined);
          }}
          placeholder={t("mobileCommunity.comments.placeholder")}
          ref={input}
          selection={placedSelection}
          invalid={over}
          style={threadStyles.input}
          value={text}
        />
      ) : (
        <View style={[threadStyles.preview, { borderColor: colors.border }]}>
          {text.trim() ? (
            <CommentMarkdown text={text} />
          ) : (
            <Text style={styles.muted}>
              {t("mobileCommunity.comments.nothingToPreview")}
            </Text>
          )}
        </View>
      )}
      <Text
        accessibilityLabel={t("mobileCommunity.comments.lengthLabel", {
          count: length,
          max: COMMENT_MAX_LENGTH
        })}
        style={[styles.caption, over && { color: colors.error }]}
      >
        {`${length}/${COMMENT_MAX_LENGTH}`}
      </Text>
      {over ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.body, { color: colors.error }]}
        >
          {t("mobileCommunity.comments.tooLong", { max: COMMENT_MAX_LENGTH })}
        </Text>
      ) : null}
      <View style={threadStyles.actions}>
        {onCancel ? (
          <Button
            disabled={save.isPending}
            grow
            label={t("mobileCommunity.comments.cancel")}
            onPress={onCancel}
          />
        ) : null}
        <Button
          disabled={
            problem !== null ||
            save.isPending ||
            (initial !== "" && text.trim() === initial.trim())
          }
          grow
          label={
            save.isPending ? t("mobileCommunity.comments.saving") : submitLabel
          }
          onPress={() => save.mutate(text.trim())}
          primary
        />
      </View>
      {save.isError ? (
        <Text
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={[styles.body, { color: colors.error }]}
        >
          {t(
            isConnectionError(save.error)
              ? "mobileCommunity.comments.offline"
              : "mobileCommunity.comments.saveError"
          )}
        </Text>
      ) : null}
    </View>
  );
}

function TextAction({
  label,
  onPress,
  accessibilityLabel,
  destructive = false,
  disabled = false,
  expanded
}: {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  destructive?: boolean;
  disabled?: boolean;
  expanded?: boolean;
}) {
  const { colors, styles } = useRecipeStyles();
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled, expanded }}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [
        threadStyles.textAction,
        pressed && styles.pressed,
        disabled && threadStyles.disabled
      ]}
    >
      <Text
        style={[
          styles.heading,
          { color: destructive ? colors.error : colors.accent }
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** The brewer's Google picture when they share it, as on the web, else their initial. */
function Avatar({ name, url }: { name: string; url: string | null }) {
  const { colors } = useThemeColors();
  const [failed, setFailed] = useState(false);
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[
        threadStyles.avatar,
        { backgroundColor: colors.background, borderColor: colors.border }
      ]}
    >
      {url && !failed ? (
        <Image
          accessibilityIgnoresInvertColors
          onError={() => setFailed(true)}
          source={{ uri: url }}
          style={threadStyles.avatarImage}
        />
      ) : (
        <Text
          style={{ color: colors.text, fontWeight: typography.weight.bold }}
        >
          {name.trim().charAt(0).toUpperCase() || "?"}
        </Text>
      )}
    </View>
  );
}

function useReloadComments(recipeId: number) {
  const queryClient = useQueryClient();
  return () =>
    void queryClient.invalidateQueries({
      queryKey: recipeCommentsKey(recipeId)
    });
}

const threadStyles = StyleSheet.create({
  comment: { gap: spacing.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
  header: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  headerText: { flex: 1, gap: 2 },
  placeholder: { fontStyle: "italic" },
  actions: {
    columnGap: spacing.md,
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: spacing.xs
  },
  textAction: { justifyContent: "center", minHeight: 44 },
  disabled: { opacity: 0.5 },
  replies: {
    borderLeftWidth: 2,
    gap: spacing.md,
    marginLeft: spacing.xs,
    paddingLeft: spacing.md
  },
  composer: { gap: spacing.sm },
  input: {
    // Long drafts scroll inside the box so the counter and buttons stay close.
    maxHeight: 240,
    minHeight: 96
  },
  preview: {
    borderRadius: radii.md,
    borderWidth: 1,
    minHeight: 96,
    padding: spacing.md
  },
  avatar: {
    alignItems: "center",
    borderRadius: radii.round,
    borderWidth: StyleSheet.hairlineWidth,
    height: 32,
    justifyContent: "center",
    overflow: "hidden",
    width: 32
  },
  avatarImage: { height: 32, width: 32 }
});
