import { useTranslation } from "react-i18next";

import { BuilderCard, BuilderHeading, BuilderText } from "./builder-ui";
import { useRecipeBuilder } from "./recipe-builder-provider";

/**
 * The opened draft's name, that it is unsaved, and its warnings and
 * assumptions, above the builder as on the website's draft page.
 */
export function DraftRecipeCard() {
  const { t } = useTranslation();
  const { target } = useRecipeBuilder();
  if (target.kind !== "draft") return null;
  const { name, warnings, assumptions } = target.details;
  const notes = [...warnings, ...assumptions];

  return (
    <BuilderCard>
      <BuilderHeading>{name}</BuilderHeading>
      <BuilderText>{t("mobileRecipes.draft.unsaved")}</BuilderText>
      {notes.map((note, index) => (
        <BuilderText key={index}>{`• ${note}`}</BuilderText>
      ))}
    </BuilderCard>
  );
}
