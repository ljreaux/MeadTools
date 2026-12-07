import { useTranslation } from "react-i18next";

import { CalculatorField, CalculatorNote, CalculatorSwitch } from "@/components/calculator-ui";

import { BuilderInput, BuilderText } from "./builder-ui";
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
  disabled = false
}: {
  details: RecipeDetails;
  nameLabel: string;
  onChange: (patch: Partial<RecipeDetails>) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <>
      <CalculatorField label={nameLabel}>
        <BuilderInput
          accessibilityLabel={nameLabel}
          editable={!disabled}
          onChangeText={(name) => onChange({ name })}
          value={details.name}
        />
      </CalculatorField>
      <CalculatorSwitch
        disabled={disabled}
        label={t("private")}
        onValueChange={(next) => onChange({ private: next })}
        value={details.private}
      />
      {details.private ? null : (
        <>
          <CalculatorSwitch
            disabled={disabled}
            label={t("notify")}
            onValueChange={(next) => onChange({ notify: next })}
            value={details.notify}
          />
          <CalculatorNote>{t("tiptext.notify").trim()}</CalculatorNote>
        </>
      )}
    </>
  );
}

/** Why the last save did not happen; the draft is still on the device. */
export function RecipeSaveProblemText({ problem }: { problem: RecipeSaveProblem | null }) {
  const { t } = useTranslation();
  if (!problem) return null;
  return (
    <BuilderText kind="error">
      {t(problem === "nameRequired" ? "nameRequired" : recipeSaveFailureKey(problem))}
    </BuilderText>
  );
}
