import * as Crypto from "expo-crypto";
import {
  router,
  useFocusEffect,
  useLocalSearchParams,
  useNavigation
} from "expo-router";
import { CommonActions } from "expo-router/react-navigation";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState
} from "react";
import { ActivityIndicator } from "react-native";
import { useTranslation } from "react-i18next";

import { decodeDraftHandoff } from "@meadtools/recipe-workflows/draft-handoff";

import { Button } from "@/components/button";
import { AccountRequired } from "@/account/account-required";
import { CalculatorScreen } from "@/components/calculator-ui";
import { useApiClient } from "@/providers/app-providers";
import { BuilderText } from "@/recipes/builder-ui";
import {
  openedRecipeDraft,
  recipeDraftFailure,
  type RecipeDraftFailure
} from "@/recipes/open-recipe-draft";
import { useRecipeBuilder } from "@/recipes/recipe-builder-provider";
import { checkedDraftLink, recipeDraftKey } from "@/recipes/recipe-draft-link";

const sha256 = (text: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);

/**
 * Opens a recipe draft link from MeadTools chat or MCP in the builder, like
 * the website's draft page. Links reach this screen through `+native-intent`.
 */
export default function RecipeDraftScreen() {
  const { mcp } = useLocalSearchParams<{ mcp?: string }>();
  // An MCP draft is kept on the server for the account it was made with.
  return mcp === undefined ? (
    <OpenRecipeDraft />
  ) : (
    <AccountRequired area="recipeDraft">
      <OpenRecipeDraft />
    </AccountRequired>
  );
}

function OpenRecipeDraft() {
  const { t } = useTranslation();
  const { mcp, token } = useLocalSearchParams<{
    mcp?: string;
    token?: string;
  }>();
  const navigation = useNavigation();
  const apiClient = useApiClient();
  const { openDraft } = useRecipeBuilder();
  const [attempt, setAttempt] = useState(0);
  // A failure belongs to the link and attempt that raised it, so another
  // link or "Try again" shows the opening state again.
  const [failed, setFailed] = useState<{
    attemptKey: string;
    failure: RecipeDraftFailure;
  } | null>(null);
  const [opened, setOpened] = useState(false);
  const opening = useRef(false);
  const link = checkedDraftLink({ mcp, token });
  const attemptKey = `${attempt}|${mcp ?? ""}|${token ?? ""}`;
  const failure =
    link.kind === "invalid"
      ? "invalid"
      : failed?.attemptKey === attemptKey
        ? failed.failure
        : null;

  const open = useEffectEvent((key: string) => {
    if (opening.current || link.kind === "invalid") return;
    opening.current = true;
    void (async () => {
      try {
        const draftKey = await recipeDraftKey(link, sha256);
        await openDraft(draftKey, async () =>
          openedRecipeDraft(
            link.kind === "mcp"
              ? await apiClient.openRecipeDraft(link.id)
              : decodeDraftHandoff(link.token)
          )
        );
        setOpened(true);
      } catch (error) {
        setFailed({ attemptKey: key, failure: recipeDraftFailure(error) });
      } finally {
        opening.current = false;
      }
    })();
  });

  // A link opens once per attempt; "Try again" starts another.
  useEffect(() => open(attemptKey), [attemptKey]);

  // The draft opens over the recipe list alone, so Back leaves it for the
  // list rather than a builder screen opened before the link. Waiting for
  // focus keeps the incoming link's own navigation from dropping this.
  useFocusEffect(
    useCallback(() => {
      if (opened)
        navigation.dispatch(
          CommonActions.reset({
            index: 1,
            routes: [{ name: "index" }, { name: "builder" }]
          })
        );
    }, [navigation, opened])
  );

  if (!failure) {
    return (
      <CalculatorScreen>
        <ActivityIndicator
          accessibilityLabel={t("mobileRecipes.draft.opening")}
        />
        <BuilderText kind="muted">
          {t("mobileRecipes.draft.opening")}
        </BuilderText>
      </CalculatorScreen>
    );
  }

  const retryable =
    failure === "offline" || failure === "session" || failure === "failed";
  return (
    <CalculatorScreen>
      <BuilderText kind="error">
        {t(`mobileRecipes.draft.errors.${failure}`)}
      </BuilderText>
      {retryable ? (
        <Button
          label={t("mobileRecipes.draft.tryAgain")}
          onPress={() => setAttempt((count) => count + 1)}
          primary
        />
      ) : null}
      <Button
        label={t("mobileRecipes.draft.backToRecipes")}
        onPress={() => router.dismissTo("/recipes")}
      />
    </CalculatorScreen>
  );
}
