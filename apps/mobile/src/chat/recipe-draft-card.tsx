import { useMemo } from "react";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import type { ChatDraftResponse } from "@meadtools/api-contract/contracts";
import { inspectChatDraft } from "@meadtools/recipe-workflows/chat-draft";
import { StockButton, StockCard, StockText } from "@/inventory/stock-ui";
import { summarizeRecipe } from "@/recipes/recipe-summary";
import { formatCalculatorResult } from "@/tools/calculator-input";

export function ChatRecipeDraftCard({ conversationId, snapshot, disabled }: {
  conversationId: string; snapshot: ChatDraftResponse; disabled: boolean;
}) {
  const { t, i18n } = useTranslation();
  const inspected = useMemo(() => inspectChatDraft(snapshot), [snapshot]);
  const handoff = inspected.status === "ready" ? inspected.handoff : null;
  const summary = handoff ? summarizeRecipe(handoff.recipeData) : null;
  const saved = Number.isSafeInteger(snapshot.savedRecipeId) && (snapshot.savedRecipeId ?? 0) > 0;
  return (
    <StockCard>
      <StockText kind="heading">{handoff?.name ?? t("mobileChat.recipeDraft")}</StockText>
      <StockText kind="muted">{t("mobileChat.draftRevision", { revision: snapshot.revision })}</StockText>
      {handoff ? (
        <>
          <StockText>{t("mobileChat.reviewDraft")}</StockText>
          {summary?.abv !== null && summary?.abv !== undefined ? <StockText>{t("ABV")}: {formatCalculatorResult(i18n.language, summary.abv, 1)}%</StockText> : null}
          {summary?.bottlingVolume ? <StockText>{formatCalculatorResult(i18n.language, summary.bottlingVolume, 2)} {t(`units.${summary.volumeUnit}`, { defaultValue: summary.volumeUnit })}</StockText> : null}
          <StockText>{handoff.recipeData.ingredients.map((ingredient) => ingredient.name).join(", ")}</StockText>
          <StockButton label={t("mobileChat.openDraftBuilder")} disabled={disabled} onPress={() => router.push({
            pathname: "/(app)/(tabs)/recipes/chat-draft",
            params: { conversationId, draftId: snapshot.id, revision: String(snapshot.revision) }
          })} />
        </>
      ) : <StockText kind={inspected.status === "invalid" ? "error" : "muted"}>{t(inspected.status === "planning" ? "mobileChat.draftPlanning" : "mobileChat.draftInvalid")}</StockText>}
      {saved ? (
        <>
          <StockText kind="muted">{t("mobileChat.draftSaved")}</StockText>
          <StockButton label={t("mobileChat.viewSavedRecipe")} disabled={disabled} onPress={() => router.push({ pathname: "/(app)/(tabs)/recipes/[id]", params: { id: String(snapshot.savedRecipeId) } })} />
        </>
      ) : null}
    </StockCard>
  );
}
