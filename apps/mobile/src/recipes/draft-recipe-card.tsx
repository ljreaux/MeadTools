import { useTranslation } from "react-i18next";

import { BuilderCard, BuilderHeading, BuilderText } from "./builder-ui";
import { useRecipeBuilder } from "./recipe-builder-provider";

/**
 * The opened draft's name, that it is unsaved, and its warnings and
 * assumptions, above the builder as on the website's draft page. A copy of
 * a public recipe names the brewer it came from instead.
 */
export function DraftRecipeCard() {
  const { t } = useTranslation();
  const { target } = useRecipeBuilder();
  if (target.kind !== "draft") return null;
  const { name, warnings, assumptions, copyOf } = target.details;
  const notes = [...warnings, ...assumptions];

  return (
    <BuilderCard>
      <BuilderHeading>{name || t("untitledRecipe")}</BuilderHeading>
      <BuilderText>
        {copyOf
          ? t("mobileCommunity.copy.unsaved", { public_username: copyOf.author ?? t("mobileCommunity.anonymous") })
          : t("mobileRecipes.draft.unsaved")}
      </BuilderText>
      {notes.map((note, index) => (
        <BuilderText key={index}>{`• ${note}`}</BuilderText>
      ))}
    </BuilderCard>
  );
}
