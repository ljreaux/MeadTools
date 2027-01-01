import { Text, View } from "react-native";
import { Button } from "@/components/button";
import { AppSymbol } from "@/components/app-symbol";
import { useChatStyles } from "./chat-ui";
import { useMemo } from "react";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import type { ChatDraftResponse } from "@meadtools/api-contract/contracts";
import { inspectChatDraft } from "@meadtools/recipe-workflows/chat-draft";
import { useThemeColors } from "@/hooks/useThemeColors";
import { StockText } from "@/inventory/stock-ui";
import { summarizeRecipe } from "@meadtools/recipe-workflows/recipe-summary";
import { formatCalculatorResult } from "@/tools/calculator-input";

export function ChatRecipeDraftCard({
  conversationId,
  snapshot,
  disabled
}: {
  conversationId: string;
  snapshot: ChatDraftResponse;
  disabled: boolean;
}) {
  const styles = useChatStyles();
  const { colors } = useThemeColors();
  const { t, i18n } = useTranslation();
  const inspected = useMemo(() => inspectChatDraft(snapshot), [snapshot]);
  const handoff = inspected.status === "ready" ? inspected.handoff : null;
  const summary = handoff ? summarizeRecipe(handoff.recipeData) : null;
  const saved =
    Number.isSafeInteger(snapshot.savedRecipeId) &&
    (snapshot.savedRecipeId ?? 0) > 0;
  const facts = [
    summary?.abv !== null && summary?.abv !== undefined
      ? `${t("ABV")} ${formatCalculatorResult(i18n.language, summary.abv, 1)}%`
      : null,
    summary?.bottlingVolume
      ? `${formatCalculatorResult(i18n.language, summary.bottlingVolume, 2)} ${t(`units.${summary.volumeUnit}`, { defaultValue: summary.volumeUnit })}`
      : null,
    t("mobileChat.draftRevision", { revision: snapshot.revision })
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <View style={styles.draftCard}>
      <View style={styles.draftHeader}>
        <AppSymbol
          name={{ ios: "doc.text", android: "description" }}
          size={18}
          tintColor={colors.text}
        />
        <Text accessibilityRole="header" style={styles.draftTitle}>
          {handoff?.name ?? t("mobileChat.recipeDraft")}
        </Text>
      </View>
      {handoff ? (
        <>
          <Text style={styles.caption}>{facts}</Text>
          {handoff.recipeData.ingredients.length ? (
            <Text numberOfLines={3} style={styles.caption}>
              {handoff.recipeData.ingredients
                .map((ingredient) => ingredient.name)
                .join(", ")}
            </Text>
          ) : null}
          <Text style={styles.caption}>{t("mobileChat.reviewDraft")}</Text>
          <Button
            primary
            label={t("mobileChat.openDraftBuilder")}
            disabled={disabled}
            onPress={() =>
              router.push({
                pathname: "/(app)/(tabs)/recipes/chat-draft",
                params: {
                  conversationId,
                  draftId: snapshot.id,
                  revision: String(snapshot.revision)
                }
              })
            }
          />
        </>
      ) : (
        <StockText kind={inspected.status === "invalid" ? "error" : "muted"}>
          {t(
            inspected.status === "planning"
              ? "mobileChat.draftPlanning"
              : "mobileChat.draftInvalid"
          )}
        </StockText>
      )}
      {saved ? (
        <>
          <Text style={styles.caption}>{t("mobileChat.draftSaved")}</Text>
          <Button
            label={t("mobileChat.viewSavedRecipe")}
            disabled={disabled}
            onPress={() =>
              router.push({
                pathname: "/(app)/(tabs)/recipes/[id]",
                params: { id: String(snapshot.savedRecipeId) }
              })
            }
          />
        </>
      ) : null}
    </View>
  );
}
