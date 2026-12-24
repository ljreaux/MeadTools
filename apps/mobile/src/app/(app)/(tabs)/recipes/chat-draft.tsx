import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator } from "react-native";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { CommonActions } from "expo-router/react-navigation";
import { useTranslation } from "react-i18next";
import { MeadToolsApiError } from "@meadtools/api-client";
import {
  chatDraftIdentitySchema,
  chatDraftBuilderKey,
  resolveChatDraftHandoff,
  ChatDraftUnavailableError,
  type ChatDraftIdentity
} from "@meadtools/recipe-workflows/chat-draft";
import { Button } from "@/components/button";
import { createMobileApiClient } from "@/api/client";
import { CalculatorScreen } from "@/components/calculator-ui";
import { useSession } from "@/providers/app-providers";
import { BuilderText } from "@/recipes/builder-ui";
import {
  openedRecipeDraft,
  recipeDraftFailure,
  type RecipeDraftFailure
} from "@/recipes/open-recipe-draft";
import { useRecipeBuilder } from "@/recipes/recipe-builder-provider";

export default function ChatDraftScreen() {
  const params = useLocalSearchParams<{
    conversationId: string;
    draftId: string;
    revision: string;
  }>();
  const { session } = useSession();
  const parsed = chatDraftIdentitySchema.safeParse(params);
  const { t } = useTranslation();
  if (!parsed.success)
    return (
      <CalculatorScreen>
        <BuilderText kind="error">{t("mobileChat.draftInvalid")}</BuilderText>
      </CalculatorScreen>
    );
  return session ? (
    <OpenChatDraft
      key={`${session.id}:${parsed.data.conversationId}:${parsed.data.draftId}:${parsed.data.revision}`}
      userId={session.id}
      identity={parsed.data}
    />
  ) : null;
}

function OpenChatDraft({
  userId,
  identity
}: {
  userId: number;
  identity: ChatDraftIdentity;
}) {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { getAccessTokenForUser } = useSession();
  const api = useMemo(
    () => createMobileApiClient(() => getAccessTokenForUser(userId)),
    [getAccessTokenForUser, userId]
  );
  const { openDraft } = useRecipeBuilder();
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState<RecipeDraftFailure | null>(null);
  const { conversationId, draftId, revision } = identity;
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        // Re-authorize against the live thread before restoring a local copy.
        // A cache entry alone is never authorization for an old chat draft.
        const thread = await api.getChatThread(conversationId, { limit: 1 });
        const checked = { conversationId, draftId, revision };
        const handoff = resolveChatDraftHandoff(thread.latestDraft, checked);
        if (!active) return;
        await openDraft(chatDraftBuilderKey(checked), async () =>
          openedRecipeDraft(handoff)
        );
        if (active)
          navigation.dispatch(
            CommonActions.reset({
              index: 1,
              routes: [{ name: "index" }, { name: "builder" }]
            })
          );
      } catch (error) {
        if (active)
          setFailure(
            error instanceof ChatDraftUnavailableError ||
              (error instanceof MeadToolsApiError &&
                [403, 404].includes(error.status))
              ? "unavailable"
              : recipeDraftFailure(error)
          );
      }
    })();
    return () => {
      active = false;
    };
  }, [api, attempt, conversationId, draftId, revision, openDraft, navigation]);

  return (
    <CalculatorScreen>
      {failure ? (
        <>
          <BuilderText kind="error">
            {t(
              failure === "unavailable"
                ? "mobileChat.draftChanged"
                : `mobileRecipes.draft.errors.${failure}`
            )}
          </BuilderText>
          <Button
            label={t("mobileRecipes.draft.tryAgain")}
            onPress={() => {
              setFailure(null);
              setAttempt((value) => value + 1);
            }}
          />
          <Button
            label={t("mobileChat.backToConversation")}
            onPress={() =>
              router.navigate({
                pathname: "/(app)/(tabs)/chat/conversation/[conversationId]",
                params: { conversationId }
              })
            }
          />
        </>
      ) : (
        <>
          <ActivityIndicator
            accessibilityLabel={t("mobileRecipes.draft.opening")}
          />
          <BuilderText kind="muted">
            {t("mobileRecipes.draft.opening")}
          </BuilderText>
        </>
      )}
    </CalculatorScreen>
  );
}
