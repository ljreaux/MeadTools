"use client";

import { MessageResponse } from "@/components/ai-elements/message";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Marker, MarkerContent } from "@/components/ui/marker";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Message as ChatMessageRow,
  MessageContent as ChatMessageContent,
  MessageFooter,
} from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import {
  ChatMessagePhoto,
  type ChatMessagePhotoSource,
} from "@/components/chat/ChatMessagePhoto";
import { PhotoReadingCard } from "@/components/chat/PhotoReadingCard";
import { RecipeDraftCard } from "@/components/chat/RecipeDraftCard";
import Header from "@/components/account/header";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useAuthToken } from "@/hooks/auth/useAuthToken";
import { useAuth } from "@/hooks/auth/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useCreateBrewEntry } from "@/hooks/reactQuery/useCreateBrewEntry";
import type { CreateBrewEntryInput } from "@/hooks/reactQuery/useAccountBrews";
import { useCreateRecipeMutation } from "@/hooks/reactQuery/useRecipeQuery";
import { useChatAccess } from "@/hooks/reactQuery/useChatAccess";
import { useCreditAccount } from "@/hooks/reactQuery/useCreditAccount";
import {
  PHONE_MEDIA_QUERY,
  useFullscreenChatViewport,
} from "@/hooks/useFullscreenChatViewport";
import { prepareBrewImage } from "@/lib/brews/prepareBrewImage";
import { qk } from "@/lib/db/queryKeys";
import { openDraftHandoff } from "@/lib/draft-handoff";
import { cn } from "@/lib/utils";
import { isRecipeData } from "@/types/recipeData";
import {
  formatChatSessionMarkdown,
  type ChatSessionMessage,
} from "@/lib/ai/chat-export";
import { withoutLegacyData } from "@/lib/ai/chat-request-body";
import type {
  ChatToolEvent,
  ChatTurnResult as ServerChatTurnResult
} from "@/lib/ai/chat-service";
import { chatPhotoErrorResponseSchema } from "@meadtools/api-contract/chat";
import type {
  ChatConversationResponse,
  ChatConversationsResponse,
  ChatConversationThreadResponse,
  ChatMessageResponse,
  CreateChatConversationResponse,
  UpdateChatConversationResponse,
  ChatPhotoErrorResponse,
  ChatPhotoUpload,
} from "@meadtools/api-contract/contracts";
import { BrewImageError } from "@meadtools/brew-domain/images";
import {
  buildRecipeDraftInputSchema,
  defaultRecipeDraftName,
  type BuildRecipeDraftInput,
} from "@meadtools/recipe-workflows";
import type { DraftHandoff } from "@meadtools/recipe-workflows/draft-handoff";
import {
  chatAnswerEventSchema,
  chatPhotoCheckSchema,
  chatProgress,
  chatToolProgressDetailSchema,
  type ChatToolProgressDetail,
  CHAT_TURN_CREDIT_WARNING_CREDITS,
  CHAT_TURN_PREAUTHORIZATION_CREDITS,
  latestRetryableUserMessageId,
} from "@meadtools/chat-domain";
import type { RecipeDataV2 } from "@meadtools/schemas";
import type { BrewActionProposal } from "@meadtools/brew-domain/action-proposal";
import {
  fetchServerSentEvents,
  type UIMessage as TanStackUIMessage,
  useChat,
} from "@tanstack/ai-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Archive,
  Copy,
  CopyCheck,
  Download,
  ExternalLink,
  LoaderCircle,
  Maximize2,
  Minimize2,
  MessageSquareText,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  Trash2,
  WalletCards,
  X,
} from "lucide-react";
import Fuse from "fuse.js";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import Image from "next/image";
import {
  type ClipboardEvent,
  FormEvent,
  KeyboardEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";

type ChatMessage = ChatSessionMessage & {
  id: string;
  status?: PersistedChatMessage["status"];
  photo?: ChatMessagePhotoSource;
};

/** The server's turn result. `photoChecks` is checked before it is shown. */
type ChatTurnResult = Omit<ServerChatTurnResult, "photoChecks"> & {
  conversationTitle?: string;
  photoChecks?: unknown;
};

type ToolActivity = {
  id: string;
  name: string;
  status: "running" | "ok" | "error";
  detail?: ChatToolProgressDetail;
};

type ChatConversation = ChatConversationResponse;

type ChatHistoryStatusFilter = "all" | "active" | "archived";

type PersistedChatMessage = ChatMessageResponse;

type RecipeChatProps = {
  compact?: boolean;
  fullscreen?: boolean;
  onClose?: () => void;
  onToggleFullscreen?: () => void;
  embedded?: boolean;
};

export default function RecipeChat({
  compact = false,
  fullscreen = false,
  onClose,
  onToggleFullscreen,
  embedded = false,
}: RecipeChatProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const token = useAuthToken();
  const { status: authStatus } = useSession();
  const canUseChat = Boolean(token) || authStatus === "authenticated";
  const showAdminDiagnostics = user?.role === "admin";
  const [input, setInput] = useState("");
  const photosEnabled = useChatAccess().data?.photosEnabled ?? false;
  const [photo, setPhoto] = useState<ChatPhotoUpload>();
  const [isPreparingPhoto, setIsPreparingPhoto] = useState(false);
  /** Photos in the transcript, keyed by message ID. */
  const [messagePhotos, setMessagePhotos] = useState<
    Record<string, ChatMessagePhotoSource>
  >({});
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [conversationId, setConversationId] = useState<string>();
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConversationSummary, setActiveConversationSummary] =
    useState<ChatConversation>();
  const [conversationNextCursor, setConversationNextCursor] = useState<
    string | null
  >(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyStatusFilter, setHistoryStatusFilter] =
    useState<ChatHistoryStatusFilter>("all");
  const [isLoadingThread, setIsLoadingThread] = useState(false);
  const [isLoadingMoreConversations, setIsLoadingMoreConversations] =
    useState(false);
  const [threadNextBeforeSequence, setThreadNextBeforeSequence] = useState<
    number | null
  >(null);
  const [isLoadingOlderMessages, setIsLoadingOlderMessages] = useState(false);
  const [threadAtCapacity, setThreadAtCapacity] = useState(false);
  const [renamingConversation, setRenamingConversation] =
    useState<ChatConversation>();
  const [conversationTitleInput, setConversationTitleInput] = useState("");
  const [deletingConversation, setDeletingConversation] =
    useState<ChatConversation>();
  const [isUpdatingConversation, setIsUpdatingConversation] = useState(false);
  const [answerPreview, setAnswerPreview] = useState("");
  const [toolActivity, setToolActivity] = useState<ToolActivity[]>([]);
  const [activeRecipeData, setActiveRecipeData] = useState<RecipeDataV2>();
  const [recipeDraftInput, setRecipeDraftInput] =
    useState<BuildRecipeDraftInput>();
  const [model, setModel] = useState<string>();
  const [error, setError] = useState<string>();
  const [insufficientCredits, setInsufficientCredits] = useState<{
    availableCredits?: number;
    requiredCredits?: number;
  }>();
  const [turnResults, setTurnResults] = useState<
    Record<string, ChatTurnResult>
  >({});
  const [copiedMessageId, setCopiedMessageId] = useState<string>();
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [savedDraftName, setSavedDraftName] = useState("");
  const [saveAsPrivate, setSaveAsPrivate] = useState(true);
  const [confirmedBrewActions, setConfirmedBrewActions] = useState<Set<string>>(
    () => new Set(),
  );
  const copyResetTimeoutRef = useRef<number | undefined>(undefined);
  const tokenRef = useRef<string | null>(null);
  const conversationIdRef = useRef<string | undefined>(undefined);
  const clientMessageIdRef = useRef<string | undefined>(undefined);
  /** The photo in the current request, and why the server refused it. */
  const sendingPhotoRef = useRef<ChatPhotoUpload | undefined>(undefined);
  const sendingTextRef = useRef("");
  const photoErrorRef = useRef<ChatPhotoErrorResponse["code"] | undefined>(
    undefined,
  );
  /** Kept so a failed turn can be retried with its photo in this session. */
  const sentPhotosRef = useRef(new Map<string, ChatPhotoUpload>());
  /** "touch", "pen" or "mouse" from the last press on the message box. */
  const inputPointerTypeRef = useRef<string | undefined>(undefined);
  const threadAtCapacityRef = useRef(false);
  const insufficientCreditsRef = useRef<
    | {
        availableCredits?: number;
        requiredCredits?: number;
      }
    | undefined
  >(undefined);
  const capacityToastShownRef = useRef(false);
  const tanStackMessagesRef = useRef<TanStackUIMessage[]>([]);
  const activeRecipeDataRef = useRef<RecipeDataV2 | undefined>(undefined);
  const recipeDraftInputRef = useRef<BuildRecipeDraftInput | undefined>(
    undefined,
  );
  const createRecipeMutation = useCreateRecipeMutation();
  const createBrewEntryMutation = useCreateBrewEntry();
  const creditAccount = useCreditAccount();
  const availableCredits = creditAccount.data?.availableCredits;
  const creditBalanceBelowPreauthorization =
    typeof availableCredits === "number" &&
    availableCredits < CHAT_TURN_PREAUTHORIZATION_CREDITS;
  const creditBalanceIsNegative = (availableCredits ?? 0) < 0;
  /** Server statuses, plus "failed" for a live turn whose request errored. */
  const [persistedMessageStatuses, setPersistedMessageStatuses] = useState<
    Record<string, PersistedChatMessage["status"]>
  >({});
  const rootRef = useRef<HTMLElement>(null);
  // The popup's expanded mode covers the screen everywhere; the account page
  // only becomes full screen on phones.
  useFullscreenChatViewport(rootRef, {
    enabled: fullscreen || embedded,
    mediaQuery: fullscreen ? undefined : PHONE_MEDIA_QUERY,
  });

  tokenRef.current = token;
  conversationIdRef.current = conversationId;
  activeRecipeDataRef.current = activeRecipeData;
  recipeDraftInputRef.current = recipeDraftInput;
  const connection = useMemo(
    () =>
      fetchServerSentEvents("/api/chat/recipe", () => ({
        ...(tokenRef.current
          ? { headers: { Authorization: `Bearer ${tokenRef.current}` } }
          : {}),
        fetchClient: async (url, init) => {
          const response = await fetch(url, withoutLegacyData(init));
          if (!response.ok && sendingPhotoRef.current) {
            const refusal = chatPhotoErrorResponseSchema.safeParse(
              await response
                .clone()
                .json()
                .catch(() => null),
            );
            if (refusal.success) photoErrorRef.current = refusal.data.code;
          }
          if (response.status === 409) {
            const payload = (await response
              .clone()
              .json()
              .catch(() => null)) as {
              error?: string;
            } | null;
            threadAtCapacityRef.current = Boolean(
              payload?.error?.includes("reached its message or content limit"),
            );
          }
          if (response.status === 402) {
            insufficientCreditsRef.current = (await response
              .clone()
              .json()
              .catch(() => null)) as
              | {
                  availableCredits?: number;
                  requiredCredits?: number;
                }
              | undefined;
          }
          return response;
        },
        body: {
          ...(conversationIdRef.current
            ? { conversationId: conversationIdRef.current }
            : {}),
          ...(clientMessageIdRef.current
            ? { clientMessageId: clientMessageIdRef.current }
            : {}),
          ...(sendingPhotoRef.current
            ? { photo: sendingPhotoRef.current }
            : {}),
          ...(activeRecipeDataRef.current
            ? { activeRecipeData: activeRecipeDataRef.current }
            : {}),
          ...(recipeDraftInputRef.current
            ? { recipeDraftInput: recipeDraftInputRef.current }
            : {}),
        },
      })),
    [],
  );

  const {
    messages: tanStackMessages,
    sendMessage,
    setMessages,
    stop,
    isLoading: isSubmitting,
  } = useChat({
    connection,
    queue: "drop",
    onCustomEvent: (eventType, data) => {
      if (eventType === "recipe.answer") {
        const preview = chatAnswerEventSchema.safeParse(data);
        if (!preview.success) return;
        if (preview.data.type === "answer_reset") setAnswerPreview("");
        else {
          const delta = preview.data.delta;
          setAnswerPreview(current => current + delta);
        }
        return;
      }
      if (eventType === "recipe.tool" && isChatTurnEvent(data)) {
        applyToolEvent(data, setToolActivity);
        return;
      }
      if (eventType !== "recipe.turn" || !isRecord(data)) return;
      const messageId = data.messageId;
      const result = data.result;
      if (typeof messageId !== "string" || !isChatTurnResult(result)) return;
      const draft = recipeDataFrom(result.toolResults);
      if (result.clearRecipeDraft) {
        setActiveRecipeData(undefined);
        setRecipeDraftInput(undefined);
        setSaveDialogOpen(false);
        setSavedDraftName("");
      } else {
        if (draft) setActiveRecipeData(draft);
        if (result.recipeDraftInput) setRecipeDraftInput(result.recipeDraftInput);
      }
      const conversationTitle = result.conversationTitle;
      if (conversationTitle) {
        setConversations((current) =>
          current.map((conversation) =>
            conversation.id === conversationIdRef.current
              ? { ...conversation, title: conversationTitle }
              : conversation,
          ),
        );
        setActiveConversationSummary((current) => {
          if (!current || current.id !== conversationIdRef.current)
            return current;
          return { ...current, title: conversationTitle };
        });
      }
      setAnswerPreview("");
      setModel(result.usage.model);
      setTurnResults((current) => ({ ...current, [messageId]: result }));
    },
    onError: () => {
      setAnswerPreview("");
      if (photoErrorRef.current) {
        returnRefusedPhoto(photoErrorRef.current);
        return;
      }
      markLatestUserMessageFailed();
      if (threadAtCapacityRef.current) {
        showThreadCapacity();
        return;
      }
      if (insufficientCreditsRef.current) {
        const credits = insufficientCreditsRef.current;
        setInsufficientCredits(credits);
        const creditError = creditErrorMessage(credits, t);
        setError(creditError);
        toast({
          title: t("chatbotTest.insufficientCredits"),
          description: creditError,
          variant: "destructive",
        });
        return;
      }
      setError(t("chatbotTest.errors.requestFailed"));
    },
    onFinish: () => {
      setAnswerPreview("");
      void queryClient.invalidateQueries({ queryKey: qk.creditAccount });
    },
  });
  tanStackMessagesRef.current = tanStackMessages;

  /**
   * `sendMessage` resolves even when the request fails, and the server only
   * marks the stored turn failed. Mirror that on the live message so it shows
   * the failure and offers Retry without reloading the thread. A request can
   * fail before React renders the new message, so the in-flight turn is found
   * by the ID it was sent with rather than from the rendered messages.
   */
  function markLatestUserMessageFailed() {
    const messageId =
      clientMessageIdRef.current ??
      [...tanStackMessagesRef.current]
        .reverse()
        .find((message) => message.role === "user")?.id;
    if (!messageId) return;
    setPersistedMessageStatuses((current) => ({
      ...current,
      [messageId]: "failed",
    }));
  }

  /**
   * The server refused the photo before saving anything, so the message goes
   * back to the composer instead of staying in the transcript as failed.
   */
  function returnRefusedPhoto(code: ChatPhotoErrorResponse["code"]) {
    const messageId = clientMessageIdRef.current;
    const text = sendingTextRef.current;
    setMessages(
      tanStackMessagesRef.current.filter((message) => message.id !== messageId),
    );
    setInput((current) => (current.trim() ? current : text));
    setPhoto(sendingPhotoRef.current);
    setError(t(`chatbotTest.photo.errors.${code}`));
    if (code === "PHOTOS_UNAVAILABLE") {
      void queryClient.invalidateQueries({ queryKey: qk.chatAccess });
    }
  }

  async function choosePhoto(file: File | undefined) {
    if (!file) return;
    setIsPreparingPhoto(true);
    setError(undefined);
    try {
      setPhoto(await prepareBrewImage(file));
    } catch (cause) {
      const tooLarge =
        cause instanceof BrewImageError && cause.code === "IMAGE_TOO_LARGE";
      setError(
        t(
          `chatbotTest.photo.errors.${tooLarge ? "PHOTO_TOO_LARGE" : "INVALID_PHOTO"}`,
        ),
      );
    } finally {
      setIsPreparingPhoto(false);
      // Lets the same file be chosen again.
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  }

  function onInputPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const file = [...event.clipboardData.files].find((item) =>
      item.type.startsWith("image/"),
    );
    // Copied text can come with a picture of itself; keep the text.
    if (!file || !photosEnabled || event.clipboardData.getData("text/plain"))
      return;
    event.preventDefault();
    void choosePhoto(file);
  }

  function showThreadCapacity() {
    setThreadAtCapacity(true);
    setError(t("chatbotTest.errors.threadCapacity"));
    if (capacityToastShownRef.current) return;
    capacityToastShownRef.current = true;
    toast({
      title: t("chatbotTest.chatLimitReached"),
      description: t("chatbotTest.errors.threadCapacity"),
      variant: "destructive",
    });
  }

  async function loadChatThread(id: string) {
    setToolActivity([]);
    setIsLoadingThread(true);
    setError(undefined);
    try {
      const response = await fetch(`/api/chat/conversations/${id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const payload = (await response.json().catch(() => null)) as
        | ChatConversationThreadResponse
        | {
            error?: string;
          }
        | null;
      if (!response.ok || !payload || !("conversation" in payload)) {
        throw new Error("Unable to load chat thread.");
      }
      const recipeData = payload.latestDraft?.recipeData;
      const draftInput = buildRecipeDraftInputSchema.safeParse(
        payload.latestDraft?.recipeDraftInput,
      );
      conversationIdRef.current = payload.conversation.id;
      setConversationId(payload.conversation.id);
      setActiveConversationSummary(payload.conversation);
      setConversations((current) => {
        const exists = current.some(
          (conversation) => conversation.id === payload.conversation.id,
        );
        if (!exists) return [payload.conversation, ...current];
        return current.map((conversation) =>
          conversation.id === payload.conversation.id
            ? payload.conversation
            : conversation,
        );
      });
      setMessages(persistedMessagesToTanStack(payload.messages));
      setPersistedMessageStatuses(
        statusesFromPersistedMessages(payload.messages),
      );
      setMessagePhotos(photosFromPersistedMessages(payload.messages));
      setThreadNextBeforeSequence(payload.nextBeforeSequence);
      setThreadAtCapacity(false);
      threadAtCapacityRef.current = false;
      capacityToastShownRef.current = false;
      setTurnResults({});
      setModel(undefined);
      setActiveRecipeData(isRecipeData(recipeData) ? recipeData : undefined);
      setRecipeDraftInput(draftInput.success ? draftInput.data : undefined);
    } catch {
      setError(t("chatbotTest.errors.threadFailed"));
    } finally {
      setIsLoadingThread(false);
    }
  }

  async function loadRecentConversations(options?: {
    append?: boolean;
    cursor?: string;
    query?: string;
    state?: Exclude<ChatHistoryStatusFilter, "all">;
  }) {
    const searchParams = new URLSearchParams({ limit: "20" });
    if (options?.cursor) searchParams.set("cursor", options.cursor);
    if (options?.query) searchParams.set("query", options.query);
    if (options?.state) searchParams.set("state", options.state);
    const response = await fetch(`/api/chat/conversations?${searchParams}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    const payload = (await response.json().catch(() => null)) as Partial<ChatConversationsResponse> | null;
    if (!response.ok || !payload?.conversations) {
      throw new Error("Unable to load chat conversations.");
    }
    setConversations((current) => {
      if (!options?.append) return payload.conversations!;
      const existing = new Set(current.map((conversation) => conversation.id));
      return [
        ...current,
        ...payload.conversations!.filter(
          (conversation) => !existing.has(conversation.id),
        ),
      ];
    });
    setConversationNextCursor(payload.nextCursor ?? null);
    return payload.conversations;
  }

  async function loadOlderMessages() {
    if (!conversationId || !threadNextBeforeSequence || isLoadingOlderMessages)
      return;
    setIsLoadingOlderMessages(true);
    try {
      const response = await fetch(
        `/api/chat/conversations/${conversationId}?beforeSequence=${threadNextBeforeSequence}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : undefined },
      );
      const payload = (await response
        .json()
        .catch(() => null)) as ChatConversationThreadResponse | null;
      if (!response.ok || !payload)
        throw new Error("Unable to load older chat messages.");
      setMessages([
        ...persistedMessagesToTanStack(payload.messages),
        ...tanStackMessagesRef.current,
      ]);
      setPersistedMessageStatuses((current) => ({
        ...current,
        ...statusesFromPersistedMessages(payload.messages),
      }));
      setMessagePhotos((current) => ({
        ...current,
        ...photosFromPersistedMessages(payload.messages),
      }));
      setThreadNextBeforeSequence(payload.nextBeforeSequence);
    } catch {
      setError(t("chatbotTest.errors.threadFailed"));
    } finally {
      setIsLoadingOlderMessages(false);
    }
  }

  async function ensureConversation(): Promise<string> {
    if (conversationIdRef.current) return conversationIdRef.current;
    const response = await fetch("/api/chat/conversations", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({}),
    });
    const payload = (await response.json().catch(() => null)) as Partial<CreateChatConversationResponse> | null;
    if (!response.ok || !payload?.conversation) {
      throw new Error("Unable to create chat conversation.");
    }
    conversationIdRef.current = payload.conversation.id;
    setConversationId(payload.conversation.id);
    setActiveConversationSummary(payload.conversation);
    setConversations((current) => [payload.conversation!, ...current]);
    return payload.conversation.id;
  }

  function startNewConversation() {
    if (isSubmitting) return;
    setToolActivity([]);
    conversationIdRef.current = undefined;
    setConversationId(undefined);
    setActiveConversationSummary(undefined);
    setMessages([]);
    setPersistedMessageStatuses({});
    setMessagePhotos({});
    setPhoto(undefined);
    sentPhotosRef.current.clear();
    setTurnResults({});
    setActiveRecipeData(undefined);
    setRecipeDraftInput(undefined);
    setModel(undefined);
    setError(undefined);
    setInput("");
    setHistoryQuery("");
    setThreadNextBeforeSequence(null);
    setThreadAtCapacity(false);
    threadAtCapacityRef.current = false;
    capacityToastShownRef.current = false;
  }

  function selectConversation(id: string) {
    setHistoryOpen(false);
    void loadChatThread(id);
  }

  function startNewConversationFromHistory() {
    setHistoryOpen(false);
    startNewConversation();
  }

  async function loadMoreConversations() {
    if (!conversationNextCursor || isLoadingMoreConversations) return;
    setIsLoadingMoreConversations(true);
    try {
      await loadRecentConversations({
        append: true,
        cursor: conversationNextCursor,
        ...(historyQuery.trim() ? { query: historyQuery.trim() } : {}),
        ...(historyStatusFilter === "all"
          ? {}
          : { state: historyStatusFilter }),
      });
    } catch {
      setError(t("chatbotTest.errors.threadFailed"));
    } finally {
      setIsLoadingMoreConversations(false);
    }
  }

  async function updateConversation(
    target: ChatConversation,
    update: { title?: string; state?: "active" | "archived" },
  ) {
    setIsUpdatingConversation(true);
    try {
      const response = await fetch(`/api/chat/conversations/${target.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(update),
      });
      const payload = (await response.json().catch(() => null)) as Partial<UpdateChatConversationResponse> | null;
      if (!response.ok || !payload?.conversation) {
        throw new Error("Unable to update chat conversation.");
      }
      setConversations((current) =>
        current.map((conversation) =>
          conversation.id === target.id ? payload.conversation! : conversation,
        ),
      );
      if (target.id === conversationId) {
        setActiveConversationSummary(payload.conversation);
      }
      if (
        target.id === conversationId &&
        payload.conversation.state === "archived"
      ) {
        startNewConversation();
        setHistoryOpen(false);
      }
      setRenamingConversation(undefined);
    } catch {
      setError(t("chatbotTest.errors.threadUpdateFailed"));
    } finally {
      setIsUpdatingConversation(false);
    }
  }

  async function deleteConversation(target: ChatConversation) {
    setIsUpdatingConversation(true);
    try {
      const response = await fetch(`/api/chat/conversations/${target.id}`, {
        method: "DELETE",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!response.ok) throw new Error("Unable to delete chat conversation.");
      setConversations((current) =>
        current.filter((conversation) => conversation.id !== target.id),
      );
      if (target.id === conversationId) {
        startNewConversation();
        setHistoryOpen(false);
      }
      setDeletingConversation(undefined);
    } catch {
      setError(t("chatbotTest.errors.threadDeleteFailed"));
    } finally {
      setIsUpdatingConversation(false);
    }
  }

  function openRenameConversation(target: ChatConversation) {
    setConversationTitleInput(target.title);
    setRenamingConversation(target);
  }

  useEffect(() => {
    if (!canUseChat) return;
    let cancelled = false;
    void loadRecentConversations()
      .then((recent) => {
        if (!cancelled && recent[0]) void loadChatThread(recent[0].id);
      })
      .catch(() => {
        if (!cancelled) setError(t("chatbotTest.errors.threadFailed"));
      });
    return () => {
      cancelled = true;
    };
    // `token` may refresh while chat is open; reload only on a real identity change.
  }, [canUseChat, token]);

  useEffect(() => {
    if (!canUseChat || !historyOpen) return;
    const timeout = window.setTimeout(() => {
      void loadRecentConversations({
        ...(historyQuery.trim() ? { query: historyQuery.trim() } : {}),
        ...(historyStatusFilter === "all"
          ? {}
          : { state: historyStatusFilter }),
      }).catch(() => setError(t("chatbotTest.errors.threadFailed")));
    }, 200);
    return () => window.clearTimeout(timeout);
    // Search is intentionally server-backed so conversations outside the loaded page remain findable.
  }, [canUseChat, historyOpen, historyQuery, historyStatusFilter, token]);

  const messages = useMemo(
    () =>
      displayMessagesFromTanStack(
        tanStackMessages,
        turnResults,
        t("additionalLinks.wiki"),
        persistedMessageStatuses,
        messagePhotos,
      ),
    [messagePhotos, persistedMessageStatuses, tanStackMessages, t, turnResults],
  );

  const latestUsage = useMemo(
    () => [...messages].reverse().find((message) => message.usage)?.usage,
    [messages],
  );
  const popupLayout = compact || fullscreen;
  const activeConversation =
    activeConversationSummary?.id === conversationId
      ? activeConversationSummary
      : conversations.find(
          (conversation) => conversation.id === conversationId,
        );
  const activeConversationTitle =
    activeConversation?.title ?? t("chatbotTest.newChat");
  const activeConversationArchived = activeConversation?.state === "archived";

  const retryableMessageId = useMemo(
    () => latestRetryableUserMessageId(messages),
    [messages],
  );
  /** Only for the newest answer: later messages supersede it. */
  const photoChecks = useMemo(() => {
    const latest = messages.at(-1);
    const checks = chatPhotoCheckSchema
      .array()
      .safeParse(latest ? turnResults[latest.id]?.photoChecks : undefined);
    return checks.success ? checks.data : [];
  }, [messages, turnResults]);
  const canRetry =
    canUseChat &&
    !isSubmitting &&
    !isLoadingThread &&
    !threadAtCapacity &&
    !activeConversationArchived &&
    !creditBalanceBelowPreauthorization;

  function submitMessage() {
    if (isPreparingPhoto) return;
    return sendChatText(input.trim(), "composer", photo);
  }

  /** Resends a failed turn's text as a new turn with a new client message ID. */
  function retryMessage(message: ChatMessage) {
    if (!canRetry) return;
    return sendChatText(
      message.content,
      "retry",
      sentPhotosRef.current.get(message.id),
    );
  }

  async function sendChatText(
    content: string,
    origin: "composer" | "retry" | "photoCheck",
    upload?: ChatPhotoUpload,
  ) {
    if ((!content && !upload) || isSubmitting) return;

    if (!canUseChat) {
      setError(t("chatbotTest.errors.noToken"));
      return;
    }
    if (creditBalanceBelowPreauthorization) {
      const credits = { availableCredits };
      setInsufficientCredits(credits);
      setError(creditErrorMessage(credits, t));
      return;
    }

    if (origin === "composer") {
      setInput("");
      setPhoto(undefined);
    }
    sendingPhotoRef.current = upload;
    sendingTextRef.current = content;
    photoErrorRef.current = undefined;
    setError(undefined);
    setInsufficientCredits(undefined);
    insufficientCreditsRef.current = undefined;
    setThreadAtCapacity(false);
    threadAtCapacityRef.current = false;
    capacityToastShownRef.current = false;
    setAnswerPreview("");
    setToolActivity([]);
    let handedToChat = false;
    try {
      await ensureConversation();
      const clientMessageId = crypto.randomUUID();
      clientMessageIdRef.current = clientMessageId;
      if (upload) {
        sentPhotosRef.current.set(clientMessageId, upload);
        setMessagePhotos((current) => ({
          ...current,
          [clientMessageId]: { status: "local", src: photoDataUrl(upload) },
        }));
      }
      handedToChat = true;
      // The live message shares the server's idempotency ID, so a failure
      // can be pinned to exactly this turn.
      await sendMessage({ content, id: clientMessageId });
      void loadRecentConversations().catch(() => undefined);
    } catch {
      // Nothing reached the transcript, so give the brewer their text back.
      if (!handedToChat && origin === "composer") {
        setInput((current) => (current.trim() ? current : content));
        setPhoto(upload);
      }
      if (threadAtCapacityRef.current) {
        showThreadCapacity();
      } else if (insufficientCreditsRef.current) {
        const credits = insufficientCreditsRef.current;
        setInsufficientCredits(credits);
        setError(creditErrorMessage(credits, t));
      } else {
        setError(t("chatbotTest.errors.requestFailed"));
      }
    } finally {
      clientMessageIdRef.current = undefined;
      sendingPhotoRef.current = undefined;
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitMessage();
  }

  function onInputKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    // Enter that confirms an IME composition (e.g. autocorrect or CJK input)
    // must not send a half-finished message.
    if (event.nativeEvent.isComposing) return;
    // Phone and tablet keyboards use Return for a new line, like other chat
    // apps; the Send button submits. A hardware keyboard with a mouse or
    // trackpad keeps Enter-to-send. How the field was last tapped wins over
    // the media query, which some touch devices (and the iOS Simulator)
    // answer as if a mouse were present.
    const lastPointer = inputPointerTypeRef.current;
    const touchTyping = lastPointer ? lastPointer !== "mouse" : !hasFinePointer();
    if (touchTyping) return;
    event.preventDefault();
    void submitMessage();
  }

  function cancelRequest() {
    stop();
    setAnswerPreview("");
    setToolActivity([]);
  }

  function openSaveDraft() {
    setSavedDraftName(
      defaultRecipeDraftName({ recipeDraftInput, recipeData: activeRecipeData }),
    );
    setSaveDialogOpen(true);
  }

  function openDraftInBuilder(handoff: DraftHandoff) {
    let returnPath: string;
    try {
      ({ returnPath } = openDraftHandoff(
        new URL("/recipe-draft", window.location.origin).href,
        localStorage,
        () => crypto.randomUUID(),
        handoff,
      ));
    } catch {
      // Browser storage can be full or turned off.
      toast({
        title: t("errorLabel"),
        description: t("chatbotTest.errors.openDraftFailed"),
        variant: "destructive",
      });
      return;
    }
    router.push(returnPath);
    // Keep the popup from covering the builder it just opened.
    if (window.matchMedia(PHONE_MEDIA_QUERY).matches) onClose?.();
    else if (fullscreen) onToggleFullscreen?.();
  }

  async function saveDraft() {
    if (!activeRecipeData || !isRecipeData(activeRecipeData)) {
      toast({
        title: t("errorLabel"),
        description: t("chatbotTest.errors.saveFailed"),
        variant: "destructive",
      });
      return;
    }
    const name = savedDraftName.trim();
    if (!name) {
      toast({
        title: t("errorLabel"),
        description: t("nameRequired"),
        variant: "destructive",
      });
      return;
    }

    try {
      await createRecipeMutation.mutateAsync({
        name,
        dataV2: activeRecipeData,
        private: saveAsPrivate,
        activityEmailsEnabled: false,
      });
      toast({ description: t("chatbotTest.saveDraftSuccess") });
      setSaveDialogOpen(false);
      router.push("/account");
    } catch {
      toast({
        title: t("errorLabel"),
        description: t("chatbotTest.errors.saveFailed"),
        variant: "destructive",
      });
    }
  }

  async function confirmBrewAction(
    actionId: string,
    proposal: BrewActionProposal,
  ) {
    try {
      await createBrewEntryMutation.mutateAsync({
        brewId: proposal.target.brewId,
        input: brewActionEntryInput(proposal),
      });
      setConfirmedBrewActions((current) => new Set(current).add(actionId));
      toast({ description: t("chatbotTest.brewActionSaved") });
    } catch {
      toast({
        title: t("errorLabel"),
        description: t("chatbotTest.errors.brewActionFailed"),
        variant: "destructive",
      });
    }
  }

  async function copyMessage(message: ChatMessage) {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedMessageId(message.id);
      if (copyResetTimeoutRef.current !== undefined) {
        window.clearTimeout(copyResetTimeoutRef.current);
      }
      copyResetTimeoutRef.current = window.setTimeout(
        () => setCopiedMessageId(undefined),
        1_500,
      );
    } catch {
      setError(t("chatbotTest.errors.copyFailed"));
    }
  }

  function exportSession() {
    const exportedAt = new Date();
    const file = new Blob(
      [
        formatChatSessionMarkdown({
          messages: messages.map((message) => ({
            ...message,
            content: message.content || "(Photo)",
          })),
          exportedAt,
          model,
        }),
      ],
      { type: "text/markdown;charset=utf-8" },
    );
    const downloadUrl = URL.createObjectURL(file);
    const downloadLink = document.createElement("a");
    downloadLink.href = downloadUrl;
    downloadLink.download = `meadtools-chat-session-${exportedAt
      .toISOString()
      .replace(/[:.]/g, "-")}.md`;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    downloadLink.remove();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);
  }

  return (
    <main
      className={
        fullscreen
          ? // Sits above the site navbar and footer and follows the keyboard.
            "fixed inset-x-0 top-[var(--chat-viewport-top,0px)] z-[1002] flex h-[var(--chat-viewport-height,100dvh)] min-h-0 w-screen flex-col bg-background p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-[100lvh] after:bg-background sm:p-6"
          : compact
            ? "flex h-[min(40rem,calc(100vh-6rem))] w-full min-w-0 flex-col rounded-xl bg-card p-3"
            : embedded
              ? // On phones the account-page chat takes the whole screen, like
                // the popup's expanded mode. The strip below it covers the
                // site footer behind Safari's translucent keyboard toolbar.
                "w-full max-sm:fixed max-sm:inset-x-0 max-sm:top-[var(--chat-viewport-top,0px)] max-sm:z-[1002] max-sm:flex max-sm:h-[var(--chat-viewport-height,100dvh)] max-sm:min-h-0 max-sm:flex-col max-sm:bg-background max-sm:px-3 max-sm:pt-2 max-sm:pb-[max(0.5rem,env(safe-area-inset-bottom))] max-sm:after:pointer-events-none max-sm:after:absolute max-sm:after:inset-x-0 max-sm:after:top-full max-sm:after:h-[100lvh] max-sm:after:bg-background"
              : "relative mx-auto mt-24 mb-24 w-11/12 max-w-5xl rounded-xl bg-background p-6 pt-16 sm:p-10 sm:pt-20"
      }
      ref={rootRef}
    >
      {/* The account page already renders the account header. */}
      {!compact && !fullscreen && !embedded ? <Header /> : null}
      {popupLayout ? (
        <div className="mb-3 flex items-center justify-between gap-3 px-1">
          <h2
            className="min-w-0 flex-1 truncate text-base font-semibold"
            title={activeConversationTitle}
          >
            {activeConversationTitle}
          </h2>
          <div className="flex items-center gap-1">
            <Button
              aria-label={
                historyOpen
                  ? t("chatbotTest.backToChat")
                  : t("chatbotTest.chatHistory")
              }
              disabled={isSubmitting || isLoadingThread}
              onClick={() => setHistoryOpen((open) => !open)}
              size="icon-xs"
              title={
                historyOpen
                  ? t("chatbotTest.backToChat")
                  : t("chatbotTest.chatHistory")
              }
              type="button"
              variant="ghost"
            >
              <MessageSquareText />
            </Button>
            <Button
              aria-label={t("chatbotTest.newChat")}
              disabled={isSubmitting}
              onClick={startNewConversation}
              size="icon-xs"
              title={t("chatbotTest.newChat")}
              type="button"
              variant="ghost"
            >
              <Plus />
            </Button>
            <Button
              aria-label={t("chatbotTest.saveDraft")}
              disabled={!activeRecipeData}
              onClick={openSaveDraft}
              size="icon-xs"
              title={t("chatbotTest.saveDraft")}
              type="button"
              variant="ghost"
            >
              <Save />
            </Button>
            {compact ? (
              <Button
                aria-label={t("chatbotPopup.openFullPage")}
                asChild
                size="icon-xs"
                title={t("chatbotPopup.openFullPage")}
                variant="ghost"
              >
                <Link href="/account/chat" scroll>
                  <ExternalLink />
                </Link>
              </Button>
            ) : null}
            <Button
              aria-label={
                fullscreen
                  ? t("chatbotPopup.collapse")
                  : t("chatbotPopup.expand")
              }
              onClick={onToggleFullscreen}
              size="icon-xs"
              title={
                fullscreen
                  ? t("chatbotPopup.collapse")
                  : t("chatbotPopup.expand")
              }
              type="button"
              variant="ghost"
            >
              {fullscreen ? <Minimize2 /> : <Maximize2 />}
            </Button>
            <Button
              aria-label={t("chatbotPopup.close")}
              onClick={onClose}
              size="icon-xs"
              title={t("chatbotPopup.close")}
              type="button"
              variant="ghost"
            >
              <X />
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-4 max-sm:hidden">
            <div>
              <h1 className="text-3xl">{t("chatbotTest.title")}</h1>
              <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
                {t("chatbotTest.description")}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                disabled={!activeRecipeData}
                onClick={openSaveDraft}
                size="icon"
                title={t("chatbotTest.saveDraft")}
                type="button"
                variant="outline"
              >
                <Save />
              </Button>
            </div>
          </div>
        </>
      )}

      <Card
        className={
          popupLayout
            ? "flex min-h-0 min-w-0 max-w-full flex-1 overflow-hidden"
            : "mt-6 overflow-hidden max-sm:mt-0 max-sm:flex max-sm:min-h-0 max-sm:flex-1 max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:shadow-none"
        }
      >
        <CardContent
          className={
            popupLayout
              ? "flex min-h-0 min-w-0 max-w-full flex-1 flex-col p-3"
              : "p-4 sm:p-6 max-sm:flex max-sm:min-h-0 max-sm:min-w-0 max-sm:flex-1 max-sm:flex-col max-sm:p-0"
          }
        >
          {historyOpen ? (
            <ChatHistoryPanel
              activeConversationId={conversationId}
              activeConversationTitle={activeConversationTitle}
              conversations={conversations}
              disabled={isSubmitting || isLoadingThread}
              hasMore={Boolean(conversationNextCursor)}
              isLoadingMore={isLoadingMoreConversations}
              onClose={() => setHistoryOpen(false)}
              onDelete={(conversation) => setDeletingConversation(conversation)}
              onLoadMore={() => void loadMoreConversations()}
              onNew={startNewConversationFromHistory}
              onRename={openRenameConversation}
              onSelect={selectConversation}
              onToggleArchived={(conversation) =>
                void updateConversation(conversation, {
                  state:
                    conversation.state === "active" ? "archived" : "active",
                })
              }
              popupLayout={popupLayout}
              query={historyQuery}
              statusFilter={historyStatusFilter}
              setQuery={setHistoryQuery}
              setStatusFilter={setHistoryStatusFilter}
              t={t}
            />
          ) : (
            <>
              {!popupLayout ? (
                <ChatThreadHeader
                  disabled={isSubmitting || isLoadingThread}
                  leadingPhoneAction={
                    <Button
                      aria-label={t("chatbotTest.backToAccount")}
                      asChild
                      size="icon-xs"
                      title={t("chatbotTest.backToAccount")}
                      variant="ghost"
                    >
                      <Link href="/account">
                        <ArrowLeft />
                      </Link>
                    </Button>
                  }
                  onHistory={() => setHistoryOpen((open) => !open)}
                  onNew={startNewConversation}
                  title={activeConversationTitle}
                  trailingPhoneActions={
                    <>
                      <Button
                        aria-label={t("chatbotTest.saveDraft")}
                        disabled={!activeRecipeData}
                        onClick={openSaveDraft}
                        size="icon-xs"
                        title={t("chatbotTest.saveDraft")}
                        type="button"
                        variant="ghost"
                      >
                        <Save />
                      </Button>
                      <Button
                        aria-label={t("chatbotTest.viewCredits")}
                        asChild
                        size="icon-xs"
                        title={t("chatbotTest.viewCredits")}
                        variant="ghost"
                      >
                        <Link href="/account/chat?tab=credits">
                          <WalletCards />
                        </Link>
                      </Button>
                    </>
                  }
                  t={t}
                />
              ) : null}
              <MessageScrollerProvider autoScroll scrollPreviousItemPeek={48}>
                <MessageScroller
                  className={
                    popupLayout
                      ? "min-h-0 flex-1 rounded-lg border bg-secondary p-2"
                      : "rounded-lg border bg-secondary p-2 max-sm:min-h-0 max-sm:flex-1 sm:h-[55vh] sm:min-h-[18rem]"
                  }
                >
                  <MessageScrollerViewport>
                    <MessageScrollerContent
                      aria-busy={isSubmitting}
                      className="px-1 py-1"
                    >
                      {threadNextBeforeSequence ? (
                        <MessageScrollerItem messageId="load-older-messages">
                          <div className="flex justify-center pb-3">
                            <Button
                              disabled={isLoadingOlderMessages}
                              onClick={() => void loadOlderMessages()}
                              size="sm"
                              type="button"
                              variant="ghost"
                            >
                              {isLoadingOlderMessages
                                ? t("chatbotTest.loadingOlderMessages")
                                : t("chatbotTest.loadOlderMessages")}
                            </Button>
                          </div>
                        </MessageScrollerItem>
                      ) : null}
                      {messages.length === 0 ? (
                        <MessageScrollerItem messageId="empty-chat">
                          <div className="flex min-h-[16rem] items-center justify-center px-4 text-center text-sm text-muted-foreground">
                            <div className="max-w-xl space-y-3">
                              <p className="font-medium text-foreground">
                                {t("chatbotTest.emptyStateTitle")}
                              </p>
                              <p>{t("chatbotTest.emptyState")}</p>
                              <p className="text-xs">
                                {t("chatbotTest.emptyStateContext")}
                              </p>
                            </div>
                          </div>
                        </MessageScrollerItem>
                      ) : (
                        messages.map((message) => {
                          const proposal =
                            message.role === "assistant"
                              ? brewActionProposalFrom(
                                  turnResults[message.id]?.toolResults,
                                )
                              : undefined;
                          return (
                            <MessageScrollerItem
                              key={message.id}
                              messageId={message.id}
                              scrollAnchor={message.role === "user"}
                            >
                              <ChatMessageRow
                                align={
                                  message.role === "user" ? "end" : "start"
                                }
                              >
                                <ChatMessageContent>
                                  {message.photo ? (
                                    <ChatMessagePhoto photo={message.photo} />
                                  ) : null}
                                  {message.content ? (
                                  <Bubble
                                    align={
                                      message.role === "user" ? "end" : "start"
                                    }
                                    className="group/bubble"
                                    variant={
                                      message.role === "user"
                                        ? "default"
                                        : "outline"
                                    }
                                  >
                                    <BubbleContent className="pr-9">
                                      <MessageResponse>
                                        {message.content}
                                      </MessageResponse>
                                    </BubbleContent>
                                    <Button
                                      aria-label={
                                        copiedMessageId === message.id
                                          ? t("chatbotTest.copiedMessage")
                                          : t("chatbotTest.copyMessage")
                                      }
                                      className="absolute right-1 top-1 opacity-0 transition-opacity group-hover/bubble:opacity-100 group-focus-within/bubble:opacity-100 focus-visible:opacity-100"
                                      onClick={() => void copyMessage(message)}
                                      size="icon-xs"
                                      title={
                                        copiedMessageId === message.id
                                          ? t("chatbotTest.copiedMessage")
                                          : t("chatbotTest.copyMessage")
                                      }
                                      type="button"
                                      variant="ghost"
                                    >
                                      {copiedMessageId === message.id ? (
                                        <CopyCheck />
                                      ) : (
                                        <Copy />
                                      )}
                                    </Button>
                                  </Bubble>
                                  ) : null}
                                  {!compact &&
                                  message.tools &&
                                  message.tools.length > 0 ? (
                                    <MessageFooter>
                                      <span>{t("chatbotTest.toolsUsed")}</span>
                                    </MessageFooter>
                                  ) : null}
                                  {message.status === "pending" ? (
                                    <MessageFooter>
                                      <span className="text-muted-foreground">
                                        {t("chatbotTest.pendingMessage")}
                                      </span>
                                    </MessageFooter>
                                  ) : message.status === "failed" ||
                                    message.status === "cancelled" ? (
                                    <MessageFooter className="flex-wrap gap-x-2 gap-y-1">
                                      <span className="text-destructive">
                                        {t("chatbotTest.interruptedMessage")}
                                      </span>
                                      {message.id === retryableMessageId &&
                                      message.photo?.status === "not_saved" ? (
                                        <span className="text-muted-foreground">
                                          {t("chatbotTest.photo.sendAgain")}
                                        </span>
                                      ) : message.id === retryableMessageId ? (
                                        <Button
                                          aria-label={t(
                                            "chatbotTest.retryMessage",
                                          )}
                                          className="h-7 px-2"
                                          disabled={!canRetry}
                                          onClick={() =>
                                            void retryMessage(message)
                                          }
                                          size="sm"
                                          title={t("chatbotTest.retryMessage")}
                                          type="button"
                                          variant="outline"
                                        >
                                          <RotateCcw />
                                          {t("chatbotTest.retry")}
                                        </Button>
                                      ) : null}
                                    </MessageFooter>
                                  ) : null}
                                  {message.id === messages.at(-1)?.id &&
                                  photoChecks.length > 0 ? (
                                    <PhotoReadingCard
                                      checks={photoChecks}
                                      disabled={!canRetry}
                                      onSend={(content) =>
                                        void sendChatText(content, "photoCheck")
                                      }
                                    />
                                  ) : null}
                                  {proposal ? (
                                    <BrewActionProposalCard
                                      confirmed={confirmedBrewActions.has(
                                        message.id,
                                      )}
                                      isConfirming={
                                        createBrewEntryMutation.isPending
                                      }
                                      onConfirm={() =>
                                        void confirmBrewAction(
                                          message.id,
                                          proposal,
                                        )
                                      }
                                      proposal={proposal}
                                    />
                                  ) : null}
                                </ChatMessageContent>
                              </ChatMessageRow>
                            </MessageScrollerItem>
                          );
                        })
                      )}

                      {activeRecipeData && !isSubmitting && !isLoadingThread ? (
                        <MessageScrollerItem messageId="recipe-draft">
                          <RecipeDraftCard
                            disabled={createRecipeMutation.isPending}
                            onOpen={openDraftInBuilder}
                            onSave={openSaveDraft}
                            recipeData={activeRecipeData}
                            recipeDraftInput={recipeDraftInput}
                          />
                        </MessageScrollerItem>
                      ) : null}
                      {isSubmitting && answerPreview ? (
                        <MessageScrollerItem messageId="recipe-answer-preview">
                          <Bubble align="start" variant="outline">
                            <BubbleContent><MessageResponse>{answerPreview}</MessageResponse></BubbleContent>
                          </Bubble>
                        </MessageScrollerItem>
                      ) : null}
                      {isSubmitting ? (
                        <MessageScrollerItem messageId="recipe-research-status">
                          <ToolActivityMarker tools={toolActivity} hasAnswerPreview={Boolean(answerPreview)} t={t} />
                        </MessageScrollerItem>
                      ) : null}
                      {toolActivity.length > 0 ? (
                        <MessageScrollerItem messageId="recipe-activity-details">
                          <ToolActivitySteps tools={toolActivity} t={t} />
                        </MessageScrollerItem>
                      ) : null}
                    </MessageScrollerContent>
                  </MessageScrollerViewport>
                  <MessageScrollerButton />
                </MessageScroller>
              </MessageScrollerProvider>

              {activeConversationArchived ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/40 px-3 py-2 text-sm">
                  <p>{t("chatbotTest.archivedChatDescription")}</p>
                  <Button
                    onClick={() => {
                      if (activeConversation) {
                        void updateConversation(activeConversation, {
                          state: "active",
                        });
                      }
                    }}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    <RotateCcw />
                    {t("chatbotTest.restoreChat")}
                  </Button>
                </div>
              ) : (
                <form
                  className={
                    popupLayout ? "mt-3 space-y-3" : "mt-5 space-y-3 max-sm:mt-2"
                  }
                  onSubmit={onSubmit}
                >
                  {photo || isPreparingPhoto ? (
                    <div className="flex items-center gap-3 rounded-md border p-2 text-sm">
                      {photo ? (
                        <Image
                          alt={t("chatbotTest.photo.preview")}
                          className="size-14 shrink-0 rounded object-cover"
                          height={56}
                          src={photoDataUrl(photo)}
                          unoptimized
                          width={56}
                        />
                      ) : null}
                      <p
                        className="min-w-0 flex-1 text-xs text-muted-foreground"
                        role="status"
                      >
                        {isPreparingPhoto
                          ? t("chatbotTest.photo.preparing")
                          : t("chatbotTest.photo.help")}
                      </p>
                      {photo ? (
                        <Button
                          aria-label={t("chatbotTest.photo.remove")}
                          disabled={isPreparingPhoto}
                          onClick={() => setPhoto(undefined)}
                          size="icon"
                          title={t("chatbotTest.photo.remove")}
                          type="button"
                          variant="ghost"
                        >
                          <X />
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                  <Textarea
                    aria-label={t("chatbotTest.inputLabel")}
                    disabled={isSubmitting}
                    onChange={(event) => setInput(event.currentTarget.value)}
                    onKeyDown={onInputKeyDown}
                    onPaste={onInputPaste}
                    onPointerDown={(event) => {
                      inputPointerTypeRef.current = event.pointerType;
                    }}
                    placeholder={t("chatbotTest.placeholder")}
                    value={input}
                  />
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      {!popupLayout ? (
                        <p className="text-xs text-muted-foreground max-sm:hidden">
                          {t("chatbotTest.localOnly")}
                        </p>
                      ) : null}
                      <ChatCreditBalance
                        availableCredits={availableCredits}
                        insufficient={Boolean(insufficientCredits)}
                        isLoading={creditAccount.isLoading}
                        t={t}
                      />
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {photosEnabled ? (
                        <>
                          <input
                            accept="image/jpeg,image/png,image/webp"
                            aria-label={t("chatbotTest.photo.attach")}
                            className="hidden"
                            onChange={(event) =>
                              void choosePhoto(event.currentTarget.files?.[0])
                            }
                            ref={photoInputRef}
                            type="file"
                          />
                          <Button
                            aria-label={t("chatbotTest.photo.attach")}
                            disabled={isSubmitting || isPreparingPhoto}
                            onClick={() => photoInputRef.current?.click()}
                            size="icon"
                            title={t("chatbotTest.photo.attach")}
                            type="button"
                            variant="ghost"
                          >
                            <Paperclip />
                          </Button>
                        </>
                      ) : (
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            aria-disabled="true"
                            aria-label={t("chatbotTest.attachmentsComingSoon")}
                            className="text-muted-foreground opacity-50"
                            size="icon"
                            title={t("chatbotTest.attachmentsComingSoon")}
                            type="button"
                            variant="ghost"
                          >
                            <Paperclip />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent
                          align="end"
                          className="w-auto max-w-64 px-3 py-2 text-sm"
                          side="top"
                        >
                          {t("chatbotTest.attachmentsComingSoon")}
                        </PopoverContent>
                      </Popover>
                      )}
                      {isSubmitting ? (
                        <Button
                          onClick={cancelRequest}
                          type="button"
                          variant="outline"
                        >
                          <X />
                          {t("chatbotTest.stopStreaming")}
                        </Button>
                      ) : (
                        <Button
                          disabled={
                            (!input.trim() && !photo) ||
                            isPreparingPhoto ||
                            !canUseChat ||
                            creditBalanceBelowPreauthorization
                          }
                          type="submit"
                        >
                          <Send />
                          {t("chatbotTest.send")}
                        </Button>
                      )}
                    </div>
                  </div>
                </form>
              )}
              {threadAtCapacity ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
                  <p>{t("chatbotTest.errors.threadCapacity")}</p>
                  <Button
                    onClick={startNewConversation}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    <Plus />
                    {t("chatbotTest.newChat")}
                  </Button>
                </div>
              ) : creditBalanceBelowPreauthorization || insufficientCredits ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
                  <p>
                    {creditBalanceIsNegative
                      ? t("chatbotTest.errors.negativeCreditBalance")
                      : creditBalanceBelowPreauthorization
                        ? t("chatbotTest.errors.belowPreauthorization", {
                            credits: CHAT_TURN_PREAUTHORIZATION_CREDITS,
                          })
                        : error}
                    {typeof (
                      availableCredits ?? insufficientCredits?.availableCredits
                    ) === "number"
                      ? ` ${t("chatbotTest.availableCredits", {
                          credits: (
                            availableCredits ??
                            insufficientCredits?.availableCredits
                          )?.toLocaleString(),
                        })}`
                      : ""}
                  </p>
                  <Button asChild size="sm" type="button" variant="outline">
                    <Link href="/account/credits">
                      {t("chatbotTest.viewCredits")}
                    </Link>
                  </Button>
                </div>
              ) : error ? (
                <p className="mt-3 text-sm text-destructive">{error}</p>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      {!popupLayout && showAdminDiagnostics ? (
        <details className="mt-4 rounded-lg border bg-card px-4 py-3 max-sm:hidden">
          <summary className="cursor-pointer text-sm font-medium">
            {t("chatbotTest.evaluatorDetails")}
          </summary>
          <div className="mt-4">
            <div className="flex items-center justify-between gap-3 pb-2">
              <p className="text-sm font-medium">{t("chatbotTest.metering")}</p>
              <Button
                disabled={messages.length === 0}
                onClick={exportSession}
                size="sm"
                type="button"
                variant="outline"
              >
                <Download />
                {t("chatbotTest.exportSession")}
              </Button>
            </div>
            <div className="grid gap-2 text-sm sm:grid-cols-3">
              <Meter label={t("chatbotTest.model")} value={model ?? "—"} />
              <Meter
                label={t("chatbotTest.tokens")}
                value={latestUsage ? String(latestUsage.totalTokens) : "—"}
              />
              <Meter
                label={t("chatbotTest.latency")}
                value={latestUsage ? `${latestUsage.latencyMs} ms` : "—"}
              />
              <Meter
                label={t("chatbotTest.inputTokens")}
                value={latestUsage ? String(latestUsage.inputTokens) : "—"}
              />
              <Meter
                label={t("chatbotTest.outputTokens")}
                value={latestUsage ? String(latestUsage.outputTokens) : "—"}
              />
              <Meter
                label={t("chatbotTest.cachedTokens")}
                value={
                  latestUsage ? String(latestUsage.cachedInputTokens) : "—"
                }
              />
            </div>
          </div>
        </details>
      ) : null}

      <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("chatbotTest.saveDraft")}</DialogTitle>
            <DialogDescription>
              {t("chatbotTest.saveDraftDescription")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <label className="grid gap-2 text-sm font-medium">
              {t("chatbotTest.saveDraftName")}
              <Input
                autoFocus
                onChange={(event) =>
                  setSavedDraftName(event.currentTarget.value)
                }
                value={savedDraftName}
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-sm font-medium">
              {t("private")}
              <Switch
                checked={saveAsPrivate}
                onCheckedChange={setSaveAsPrivate}
              />
            </label>
          </div>
          <DialogFooter>
            <Button
              disabled={
                !savedDraftName.trim() || createRecipeMutation.isPending
              }
              onClick={() => void saveDraft()}
              type="button"
            >
              <Save />
              {createRecipeMutation.isPending
                ? t("saving")
                : t("chatbotTest.saveDraft")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(renamingConversation)}
        onOpenChange={(open) => {
          if (!open && !isUpdatingConversation)
            setRenamingConversation(undefined);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("chatbotTest.renameChat")}</DialogTitle>
            <DialogDescription>
              {t("chatbotTest.renameChatDescription")}
            </DialogDescription>
          </DialogHeader>
          <label className="grid gap-2 text-sm font-medium">
            {t("chatbotTest.chatTitle")}
            <Input
              autoFocus
              onChange={(event) =>
                setConversationTitleInput(event.currentTarget.value)
              }
              value={conversationTitleInput}
            />
          </label>
          <DialogFooter>
            <Button
              disabled={
                !renamingConversation ||
                !conversationTitleInput.trim() ||
                isUpdatingConversation
              }
              onClick={() => {
                if (!renamingConversation) return;
                void updateConversation(renamingConversation, {
                  title: conversationTitleInput.trim(),
                });
              }}
              type="button"
            >
              {isUpdatingConversation ? t("saving") : t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deletingConversation)}
        onOpenChange={(open) => {
          if (!open && !isUpdatingConversation)
            setDeletingConversation(undefined);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("chatbotTest.deleteChat")}</DialogTitle>
            <DialogDescription>
              {t("chatbotTest.deleteChatDescription")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              disabled={isUpdatingConversation}
              onClick={() => setDeletingConversation(undefined)}
              type="button"
              variant="outline"
            >
              {t("cancel")}
            </Button>
            <Button
              disabled={!deletingConversation || isUpdatingConversation}
              onClick={() => {
                if (deletingConversation)
                  void deleteConversation(deletingConversation);
              }}
              type="button"
              variant="destructive"
            >
              <Trash2 />
              {t("chatbotTest.deleteChat")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

/** True when a mouse or trackpad is available, i.e. not a touch-only device. */
function hasFinePointer(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return true;
  return window.matchMedia("(any-pointer: fine)").matches;
}

function persistedMessagesToTanStack(
  messages: PersistedChatMessage[],
): TanStackUIMessage[] {
  return messages.map((message) => ({
    id: message.id,
    role: message.role,
    parts: [{ type: "text", content: message.content }],
  })) as TanStackUIMessage[];
}

function photoDataUrl(photo: ChatPhotoUpload): string {
  return `data:${photo.content_type};base64,${photo.base64}`;
}

function photosFromPersistedMessages(
  messages: PersistedChatMessage[],
): Record<string, ChatMessagePhotoSource> {
  return Object.fromEntries(
    messages.flatMap((message) =>
      message.photo ? [[message.id, message.photo]] : [],
    ),
  );
}

function statusesFromPersistedMessages(
  messages: PersistedChatMessage[],
): Record<string, PersistedChatMessage["status"]> {
  return Object.fromEntries(
    messages.map((message) => [message.id, message.status]),
  );
}

function ChatCreditBalance({
  availableCredits,
  insufficient,
  isLoading,
  t,
}: {
  availableCredits: number | undefined;
  insufficient: boolean;
  isLoading: boolean;
  t: (key: string, options?: Record<string, unknown>) => string;
}) {
  const label = isLoading
    ? t("credits.available")
    : t("chatbotTest.availableCredits", {
        credits: (availableCredits ?? 0).toLocaleString(),
      });
  return (
    <p
      className={cn(
        "mt-1 flex items-center gap-1 text-xs",
        !isLoading &&
          (insufficient ||
            (availableCredits ?? 0) < CHAT_TURN_PREAUTHORIZATION_CREDITS)
          ? "text-destructive"
          : !isLoading &&
              (availableCredits ?? 0) <= CHAT_TURN_CREDIT_WARNING_CREDITS
            ? "text-warning"
            : "text-muted-foreground",
      )}
      title={label}
    >
      <WalletCards aria-hidden="true" className="size-3" />
      <span>{isLoading ? "…" : label}</span>
    </p>
  );
}

function creditErrorMessage(
  credits: { availableCredits?: number },
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  return typeof credits.availableCredits === "number" &&
    credits.availableCredits < 0
    ? t("chatbotTest.errors.negativeCreditBalance")
    : t("chatbotTest.errors.insufficientCredits");
}

/**
 * The thread title and actions above the account-page transcript. On phones,
 * where that page is full screen, it is the top bar and also carries the way
 * back to the account and the actions the page header would show.
 */
function ChatThreadHeader({
  disabled,
  leadingPhoneAction,
  onHistory,
  onNew,
  title,
  trailingPhoneActions,
  t,
}: {
  disabled: boolean;
  leadingPhoneAction?: ReactNode;
  onHistory: () => void;
  onNew: () => void;
  title: string;
  trailingPhoneActions?: ReactNode;
  t: (key: string, options?: Record<string, unknown>) => string;
}) {
  return (
    <div className="mb-3 flex min-w-0 items-center justify-between gap-3 rounded-lg border bg-muted/20 px-3 py-2 max-sm:mb-2 max-sm:gap-1 max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:px-0 max-sm:py-0">
      {leadingPhoneAction ? (
        <div className="-ml-1 shrink-0 sm:hidden">{leadingPhoneAction}</div>
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground max-sm:hidden">
          {t("chatbotTest.currentChatLabel")}
        </p>
        <p className="truncate text-sm font-medium" title={title}>
          {title}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          aria-label={t("chatbotTest.chatHistory")}
          disabled={disabled}
          onClick={onHistory}
          size="icon-xs"
          title={t("chatbotTest.chatHistory")}
          type="button"
          variant="ghost"
        >
          <MessageSquareText />
        </Button>
        <Button
          aria-label={t("chatbotTest.newChat")}
          disabled={disabled}
          onClick={onNew}
          size="icon-xs"
          title={t("chatbotTest.newChat")}
          type="button"
          variant="ghost"
        >
          <Plus />
        </Button>
        {trailingPhoneActions ? (
          <div className="flex items-center gap-1 sm:hidden">
            {trailingPhoneActions}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ChatHistoryPanel({
  activeConversationId,
  activeConversationTitle,
  conversations,
  disabled,
  hasMore,
  isLoadingMore,
  onClose,
  onDelete,
  onLoadMore,
  onNew,
  onRename,
  onSelect,
  onToggleArchived,
  popupLayout,
  query,
  statusFilter,
  setQuery,
  setStatusFilter,
  t,
}: {
  activeConversationId: string | undefined;
  activeConversationTitle: string;
  conversations: ChatConversation[];
  disabled: boolean;
  hasMore: boolean;
  isLoadingMore: boolean;
  onClose: () => void;
  onDelete: (conversation: ChatConversation) => void;
  onLoadMore: () => void;
  onNew: () => void;
  onRename: (conversation: ChatConversation) => void;
  onSelect: (id: string) => void;
  onToggleArchived: (conversation: ChatConversation) => void;
  popupLayout: boolean;
  query: string;
  statusFilter: ChatHistoryStatusFilter;
  setQuery: (query: string) => void;
  setStatusFilter: (filter: ChatHistoryStatusFilter) => void;
  t: (key: string, options?: Record<string, unknown>) => string;
}) {
  const matchingConversations = useMemo(() => {
    const byStatus = conversations.filter(
      (conversation) =>
        statusFilter === "all" || conversation.state === statusFilter,
    );
    if (!query.trim()) return byStatus;
    return new Fuse(byStatus, {
      keys: ["title"],
      threshold: 0.4,
      ignoreLocation: true,
    })
      .search(query)
      .map((result) => result.item);
  }, [conversations, query, statusFilter]);

  return (
    <section
      className={
        popupLayout
          ? "flex min-h-0 min-w-0 max-w-full flex-1 flex-col"
          : "flex flex-col max-sm:min-h-0 max-sm:flex-1 sm:h-[55vh] sm:min-h-[18rem]"
      }
    >
      <div className="border-b pb-3">
        <Button
          className="-ml-2"
          onClick={onClose}
          size="sm"
          type="button"
          variant="ghost"
        >
          <ArrowLeft />
          {t("chatbotTest.backToChat")}
        </Button>
        <div className="mt-2 min-w-0">
          <p className="text-sm font-medium">{t("chatbotTest.chatHistory")}</p>
          <p className="text-xs text-muted-foreground">
            {t("chatbotTest.chatHistoryDescription")}
          </p>
        </div>
      </div>
      <div className="space-y-3 py-3">
        <Button
          className="w-full"
          disabled={disabled}
          onClick={onNew}
          type="button"
        >
          <Plus />
          {t("chatbotTest.newChat")}
        </Button>
        <div
          className={
            popupLayout
              ? "grid min-w-0 max-w-full gap-2"
              : "grid gap-2 sm:grid-cols-[minmax(0,1fr)_8.5rem]"
          }
        >
          <InputGroup>
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              aria-label={t("chatbotTest.searchChats")}
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder={t("chatbotTest.searchChats")}
              value={query}
            />
            {query ? (
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  aria-label={t("clear")}
                  onClick={() => setQuery("")}
                  size="icon-xs"
                  type="button"
                  variant="ghost"
                >
                  <X />
                </InputGroupButton>
              </InputGroupAddon>
            ) : null}
          </InputGroup>
          <Select
            onValueChange={(value) =>
              setStatusFilter(value as ChatHistoryStatusFilter)
            }
            value={statusFilter}
          >
            <SelectTrigger
              aria-label={t("chatbotTest.chatStatus")}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className={popupLayout ? "z-[1002]" : undefined}>
              <SelectItem value="all">{t("chatbotTest.allChats")}</SelectItem>
              <SelectItem value="active">
                {t("chatbotTest.activeChats")}
              </SelectItem>
              <SelectItem value="archived">
                {t("chatbotTest.archivedChats")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="min-h-0 min-w-0 max-w-full flex-1 overflow-x-hidden overflow-y-auto rounded-lg border bg-muted/30 p-2">
        {matchingConversations.length > 0 ? (
          <div className="space-y-1">
            {matchingConversations.map((conversation) => {
              const archived = conversation.state === "archived";
              return (
                <div
                  className={
                    "group flex min-w-0 items-center gap-1 rounded-md border p-1 transition-colors " +
                    (conversation.id === activeConversationId
                      ? "border-primary/60 bg-card shadow-sm"
                      : archived
                        ? "border-border bg-muted/50"
                        : "border-border bg-card shadow-xs hover:border-primary/40 hover:bg-card")
                  }
                  key={conversation.id}
                >
                  <Button
                    className="h-auto min-w-0 max-w-full flex-1 justify-start px-3 py-2 text-left"
                    disabled={disabled}
                    onClick={() => onSelect(conversation.id)}
                    type="button"
                    variant="ghost"
                  >
                    <MessageSquareText className="mt-0.5 shrink-0" />
                    <span className="min-w-0 max-w-full flex-1">
                      <span className="block truncate">
                        {conversation.title}
                      </span>
                      <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                        {archived ? `${t("chatbotTest.archivedChat")} · ` : ""}
                        {formatConversationDate(conversation.lastActivityAt)}
                      </span>
                    </span>
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        aria-label={t("chatbotTest.chatActions")}
                        className="mr-1 shrink-0 border bg-card shadow-xs"
                        disabled={disabled}
                        size="icon-xs"
                        type="button"
                        variant="ghost"
                      >
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      className={popupLayout ? "z-[1002]" : undefined}
                    >
                      <DropdownMenuItem onSelect={() => onRename(conversation)}>
                        <Pencil />
                        {t("chatbotTest.renameChat")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => onToggleArchived(conversation)}
                      >
                        {archived ? <RotateCcw /> : <Archive />}
                        {archived
                          ? t("chatbotTest.restoreChat")
                          : t("chatbotTest.archiveChat")}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onSelect={() => onDelete(conversation)}
                      >
                        <Trash2 />
                        {t("chatbotTest.deleteChat")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              );
            })}
            {hasMore ? (
              <Button
                className="mt-2 w-full"
                disabled={disabled || isLoadingMore}
                onClick={onLoadMore}
                size="sm"
                type="button"
                variant="ghost"
              >
                {isLoadingMore
                  ? t("chatbotTest.loadingMoreChats")
                  : t("chatbotTest.loadMoreChats")}
              </Button>
            ) : null}
          </div>
        ) : (
          <p className="px-3 py-6 text-sm text-muted-foreground">
            {query.trim()
              ? t("chatbotTest.noChatResults")
              : t("chatbotTest.noChats")}
          </p>
        )}
      </div>
      {activeConversationId ? (
        <p className="pt-3 text-xs text-muted-foreground">
          {t("chatbotTest.currentChat", { title: activeConversationTitle })}
        </p>
      ) : null}
    </section>
  );
}

function formatConversationDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(date);
}

function Meter({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-muted/40 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 break-all font-medium">{value}</p>
    </div>
  );
}

function BrewActionProposalCard({
  confirmed,
  isConfirming,
  onConfirm,
  proposal,
}: {
  confirmed: boolean;
  isConfirming: boolean;
  onConfirm: () => void;
  proposal: BrewActionProposal;
}) {
  const { t } = useTranslation();

  return (
    <Card className="mt-2 w-full max-w-xl border-primary/30 bg-card shadow-none">
      <CardHeader className="space-y-1 pb-2">
        <CardTitle className="text-sm">
          {t("chatbotTest.brewActionReview")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">{proposal.summary}</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-md bg-muted/50 p-3 text-sm">
          <p className="font-medium">{t("chatbotTest.brewActionTarget")}</p>
          <p className="mt-1 text-muted-foreground">
            {proposal.target.brewLabel}
          </p>
        </div>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">
            {t("chatbotTest.brewActionDetails")}
          </summary>
          <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap break-words text-xs text-muted-foreground">
            {JSON.stringify(proposal.entry, null, 2)}
          </pre>
        </details>
        <Button
          disabled={confirmed || isConfirming}
          onClick={onConfirm}
          size="sm"
          type="button"
        >
          {confirmed
            ? t("chatbotTest.brewActionSaved")
            : isConfirming
              ? t("chatbotTest.brewActionSaving")
              : t("chatbotTest.brewActionConfirm")}
        </Button>
      </CardContent>
    </Card>
  );
}

function ToolActivityMarker({
  tools,
  hasAnswerPreview,
  t,
}: {
  tools: ToolActivity[];
  hasAnswerPreview: boolean;
  t: (key: string, values?: Record<string, string | number>) => string;
}) {
  const progress = chatProgress(tools, hasAnswerPreview);
  const activityKey = progress.phase === "working" ? toolActivityKey(progress.toolName) : undefined;
  const message = activityKey
    ? t(`chatbotTest.${activityKey}`)
    : progress.phase === "recovering"
      ? t("chatbotTest.toolActivityRecovering")
      : progress.phase === "writing"
        ? t("chatbotTest.toolActivityWriting")
        : t("chatbotTest.toolActivityRunning");

  const current = [...tools].reverse().find(tool => tool.status === "running") ?? tools.at(-1);
  const specific = current?.detail?.subject
    ? t("chatbotTest.progressSubject", { activity: message, subject: current.detail.subject }) : message;
  return (
    <Bubble align="start" variant="outline">
      <BubbleContent className="px-3 py-2">
        <Marker className="text-foreground" role="status">
          <LoaderCircle className="animate-spin" />
          <MarkerContent className="shimmer">{specific}</MarkerContent>
        </Marker>
        {progress.phase === "recovering" && current?.detail?.issue ? (
          <p className="mt-1 text-sm">{t(`chatbotTest.progressIssue_${current.detail.issue}`, { status: current.detail.httpStatus ?? "" })}</p>
        ) : null}
      </BubbleContent>
    </Bubble>
  );
}

function displayMessagesFromTanStack(
  messages: TanStackUIMessage[],
  turnResults: Record<string, ChatTurnResult>,
  wikiLabel: string,
  persistedMessageStatuses: Record<string, PersistedChatMessage["status"]>,
  messagePhotos: Record<string, ChatMessagePhotoSource>,
): ChatMessage[] {
  return messages.flatMap((message) => {
    if (message.role !== "user" && message.role !== "assistant") return [];
    const content = message.parts
      .flatMap((part) => (part.type === "text" ? [part.content] : []))
      .join("\n")
      .trim();
    const photo = messagePhotos[message.id];
    if (!content && !photo) return [];
    const result = turnResults[message.id];
    return [
      {
        id: message.id,
        role: message.role,
        content:
          message.role === "assistant"
            ? appendFetchedWikiSource(content, result?.toolResults, wikiLabel)
            : content,
        ...(result
          ? {
              tools: result.toolResults.map(({ toolName }) => toolName),
              usage: result.usage,
            }
          : {}),
        ...(persistedMessageStatuses[message.id]
          ? { status: persistedMessageStatuses[message.id] }
          : {}),
        ...(photo ? { photo } : {}),
      },
    ];
  });
}

/**
 * The source is carried in the structured turn result as well as the model
 * text. Rendering it here makes the citation dependable even if the model
 * ignores its final Markdown-link instruction.
 */
function appendFetchedWikiSource(
  content: string,
  toolResults: ChatTurnResult["toolResults"] | undefined,
  wikiLabel: string,
): string {
  const sourceUrl = fetchedWikiSourceUrl(toolResults);
  if (!sourceUrl || content.includes(sourceUrl)) return content;
  return `${content}\n\n[${wikiLabel}](${sourceUrl})`;
}

function fetchedWikiSourceUrl(
  toolResults: ChatTurnResult["toolResults"] | undefined,
): string | undefined {
  if (!toolResults) return undefined;
  for (const toolResult of [...toolResults].reverse()) {
    if (
      toolResult.toolName !== "fetch_wiki_page" ||
      !isRecord(toolResult.result)
    )
      continue;
    if (
      toolResult.result.status !== "ok" ||
      !isRecord(toolResult.result.result)
    )
      continue;
    const url = toolResult.result.result.url;
    if (
      typeof url === "string" &&
      url.startsWith("https://wiki.meadtools.com/")
    ) {
      return url;
    }
  }
  return undefined;
}

function brewActionProposalFrom(
  toolResults: ChatTurnResult["toolResults"] | undefined,
): BrewActionProposal | undefined {
  if (!toolResults) return undefined;
  for (const toolResult of [...toolResults].reverse()) {
    if (
      toolResult.toolName !== "prepare_brew_action" ||
      !isRecord(toolResult.result)
    )
      continue;
    if (
      toolResult.result.status !== "ok" ||
      !isRecord(toolResult.result.result)
    )
      continue;
    const proposal = toolResult.result.result;
    if (
      proposal.version === 1 &&
      proposal.kind === "create_brew_entry" &&
      isRecord(proposal.target) &&
      typeof proposal.target.brewId === "string" &&
      typeof proposal.target.brewLabel === "string" &&
      typeof proposal.summary === "string" &&
      isRecord(proposal.entry) &&
      typeof proposal.entry.type === "string"
    ) {
      return proposal as BrewActionProposal;
    }
  }
  return undefined;
}

function brewActionEntryInput(
  proposal: BrewActionProposal,
): CreateBrewEntryInput {
  return {
    ...proposal.entry,
    client_entry_id: crypto.randomUUID(),
  } as CreateBrewEntryInput;
}

function isChatTurnEvent(value: unknown): value is ChatToolEvent {
  return (
    isRecord(value) &&
    (value.type === "tool_call" || value.type === "tool_result") &&
    typeof value.toolName === "string" &&
    (value.type !== "tool_result" || typeof value.status === "string")
  );
}

function applyToolEvent(
  event: ChatToolEvent,
  setToolActivity: (
    action: (current: ToolActivity[]) => ToolActivity[],
  ) => void,
) {
  const parsedDetail = chatToolProgressDetailSchema.safeParse(event.detail);
  const detail = parsedDetail.success ? parsedDetail.data : undefined;
  if (event.type === "tool_call") {
    setToolActivity((current) => [
      ...current,
      { id: crypto.randomUUID(), name: event.toolName, status: "running", detail },
    ]);
    return;
  }
  setToolActivity((current) =>
    markToolComplete(current, event.toolName, event.status, detail),
  );
}

function markToolComplete(
  tools: ToolActivity[],
  toolName: string,
  status: unknown,
  detail?: ChatToolProgressDetail,
): ToolActivity[] {
  const nextStatus: ToolActivity["status"] = status === "ok" ? "ok" : "error";
  const toolIndex = tools.map((tool) => tool.name).lastIndexOf(toolName);
  if (toolIndex === -1) return tools;

  return tools.map((tool, index) =>
    index === toolIndex ? { ...tool, status: nextStatus, detail: { ...tool.detail, ...detail } } : tool,
  );
}

function isChatTurnResult(value: unknown): value is ChatTurnResult {
  return (
    isRecord(value) &&
    typeof value.answer === "string" &&
    Array.isArray(value.toolResults) &&
    isRecord(value.usage) &&
    typeof value.usage.model === "string" &&
    typeof value.usage.totalTokens === "number"
  );
}

function recipeDataFrom(
  toolResults: ChatTurnResult["toolResults"],
): RecipeDataV2 | undefined {
  for (const toolResult of [...toolResults].reverse()) {
    if (!isRecord(toolResult.result) || toolResult.result.status !== "ok")
      continue;
    const workflow = toolResult.result.result;
    if (
      isRecord(workflow) &&
      workflow.status === "recipe" &&
      isRecord(workflow.recipeData)
    ) {
      return workflow.recipeData as RecipeDataV2;
    }
  }
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}


function toolActivityKey(name: string): string | undefined {
  if (["list_recipes", "get_recipe"].includes(name)) return "progressRecipe";
  if (["list_brews", "get_brew", "get_brew_timeline", "get_brew_sensor_history", "summarize_brew_sensor_history"].includes(name)) return "progressBrew";
  if (["build_recipe_draft", "calculate_gravity_target", "evaluate_recipe", "explain_recipe"].includes(name)) return "progressCalculation";
  if (["search_wiki", "fetch_wiki_page"].includes(name)) return "progressSources";
  if (["search_ingredients", "search_additives", "search_yeasts"].includes(name)) return "progressCatalog";
  if (name === "read_photo") return "progressPhoto";
  if (name === "record_recipe_plan") return "progressPlan";
  if (name === "prepare_brew_action") return "progressProposal";
  return undefined;
}


function ToolActivitySteps({ tools, t }: { tools: ToolActivity[]; t: (key: string, values?: Record<string, string | number>) => string }) {
  return (
    <details className="rounded-md border px-3 py-2 text-sm">
      <summary className="cursor-pointer">{t("chatbotTest.progressDetailsTitle")}</summary>
      <ol className="mt-2 space-y-3">
        {tools.map(tool => (
          <li key={tool.id}>
            <p className="font-medium">{t(`chatbotTest.${toolActivityKey(tool.name) ?? "toolActivityRunning"}`)}</p>
            {tool.detail?.subject ? <p>{tool.detail.subject}</p> : null}
            <p className="text-xs text-muted-foreground">{t(`chatbotTest.${tool.detail?.cached ? "progressReused" : tool.status === "running" ? "progressInFlight" : tool.status === "error" ? "progressIssue" : "progressComplete"}`)}</p>
            {tool.detail?.count !== undefined ? <p>{t("chatbotTest.progressResultCount", { count: tool.detail.count })}</p> : null}
            {tool.detail?.issue ? <p>{t(`chatbotTest.progressIssue_${tool.detail.issue}`, { status: tool.detail.httpStatus ?? "" })}</p> : null}
            {tool.detail?.missing?.length ? <p>{t("chatbotTest.progressMissing", { fields: tool.detail.missing.map(field => t(`chatbotTest.progressField_${field}`)).join(", ") })}</p> : null}
          </li>
        ))}
      </ol>
    </details>
  );
}
