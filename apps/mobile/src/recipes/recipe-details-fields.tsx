import { useTranslation } from "react-i18next";

import { TextField } from "@/components/text-field";
import {
  CalculatorField,
  CalculatorNote,
  CalculatorSwitch
} from "@/components/calculator-ui";

import { BuilderText } from "./builder-ui";
import type { RecipeDetails } from "./recipe-builder-provider";
import { recipeSaveFailureKey } from "./recipe-save-failure";
import type { RecipeSaveProblem } from "./use-recipe-save";

/**
 * A recipe's name, privacy and activity emails, as on the web's save dialogs:
 * activity emails are offered only for a public recipe.
 */
export function RecipeDetailsFields({
  details,
  nameLabel,
  onChange,
  problem,
  disabled = false
}: {
  details: RecipeDetails;
  nameLabel: string;
  onChange: (patch: Partial<RecipeDetails>) => void;
  /** Why the last save did not happen; a missing name is shown at the name. */
  problem: RecipeSaveProblem | null;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <>
      <CalculatorField
        label={nameLabel}
        warning={problem === "nameRequired" ? t("nameRequired") : null}
      >
        <TextField
          accessibilityLabel={nameLabel}
          editable={!disabled}
          invalid={problem === "nameRequired"}
          onChangeText={(name) => onChange({ name })}
          value={details.name}
        />
      </CalculatorField>
      <CalculatorSwitch
        disabled={disabled}
        label={t("mobileRecipes.save.private")}
        onValueChange={(next) => onChange({ private: next })}
        value={details.private}
      />
      <CalculatorNote>
        {t(
          details.private
            ? "mobileRecipes.save.privateHint"
            : "mobileRecipes.save.publicHint"
        )}
      </CalculatorNote>
      {details.private ? null : (
        <>
          <CalculatorSwitch
            disabled={disabled}
            label={t("mobileRecipes.save.activityEmails")}
            onValueChange={(next) => onChange({ notify: next })}
            value={details.notify}
          />
          <CalculatorNote>
            {t("mobileRecipes.save.activityEmailsHint")}
          </CalculatorNote>
        </>
      )}
    </>
  );
}

/** Why the last save did not happen, other than a missing name; the draft is still on the device. */
export function RecipeSaveProblemText({
  problem
}: {
  problem: RecipeSaveProblem | null;
}) {
  const { t } = useTranslation();
  if (!problem || problem === "nameRequired") return null;
  return (
    <BuilderText kind="error">{t(recipeSaveFailureKey(problem))}</BuilderText>
  );
}
