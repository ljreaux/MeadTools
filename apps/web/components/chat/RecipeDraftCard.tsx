"use client";

import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { FileText, Save, SquarePen } from "lucide-react";
import { roundForDisplay } from "@meadtools/core/numeric";
import { inspectChatDraft } from "@meadtools/recipe-workflows/chat-draft";
import type { DraftHandoff } from "@meadtools/recipe-workflows/draft-handoff";
import { summarizeRecipe } from "@meadtools/recipe-workflows/recipe-summary";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/** The chat's current recipe draft, which can be opened without saving it. */
export function RecipeDraftCard({
  recipeData,
  recipeDraftInput,
  disabled,
  onOpen,
  onSave,
}: {
  recipeData: unknown;
  recipeDraftInput: unknown;
  disabled: boolean;
  onOpen: (handoff: DraftHandoff) => void;
  onSave: () => void;
}) {
  const { t, i18n } = useTranslation();
  const inspected = useMemo(
    () => inspectChatDraft({ recipeData, recipeDraftInput }),
    [recipeData, recipeDraftInput],
  );
  if (inspected.status === "planning") return null;
  if (inspected.status === "invalid") {
    return (
      <p className="text-sm text-destructive">{t("mobileChat.draftInvalid")}</p>
    );
  }

  const { handoff } = inspected;
  const summary = summarizeRecipe(handoff.recipeData);
  const format = (value: number, digits: number) =>
    new Intl.NumberFormat(i18n.language, {
      maximumFractionDigits: digits,
    }).format(roundForDisplay(value, digits));
  const facts = [
    summary && summary.abv !== null
      ? `${t("ABV")} ${format(summary.abv, 1)}%`
      : null,
    summary?.bottlingVolume
      ? `${format(summary.bottlingVolume, 2)} ${t(`units.${summary.volumeUnit}`, { defaultValue: summary.volumeUnit })}`
      : null,
  ].filter(Boolean);
  const ingredients = handoff.recipeData.ingredients
    .map((ingredient) => ingredient.name)
    .filter(Boolean)
    .join(", ");

  return (
    <Card
      aria-label={t("mobileChat.recipeDraft")}
      className="w-full max-w-md shadow-none"
      role="group"
    >
      <CardHeader className="space-y-1 p-4 pb-2">
        <CardTitle className="flex items-start gap-2 text-sm">
          <FileText aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0 break-words">{handoff.name}</span>
        </CardTitle>
        {facts.length > 0 ? (
          <CardDescription>{facts.join(" · ")}</CardDescription>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-2 px-4 pb-3 text-sm text-muted-foreground">
        {ingredients ? <p className="line-clamp-3">{ingredients}</p> : null}
        <p>{t("mobileChat.reviewDraft")}</p>
      </CardContent>
      <CardFooter className="flex-wrap gap-2 p-4 pt-0">
        <Button
          disabled={disabled}
          onClick={() => onOpen(handoff)}
          size="sm"
          type="button"
        >
          <SquarePen />
          {t("mobileChat.openDraftBuilder")}
        </Button>
        <Button
          disabled={disabled}
          onClick={onSave}
          size="sm"
          type="button"
          variant="outline"
        >
          <Save />
          {t("chatbotTest.saveDraft")}
        </Button>
      </CardFooter>
    </Card>
  );
}
