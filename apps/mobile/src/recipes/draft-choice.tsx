import { useTranslation } from "react-i18next";

import { Button } from "@/components/button";
import { CalculatorScreen } from "@/components/calculator-ui";

import { BuilderCard, BuilderHeading, BuilderText } from "./builder-ui";
import { useRecipeBuilder } from "./recipe-builder-provider";

/**
 * After signing in with two unsaved recipes on the device, asks which one to
 * keep. Nothing is removed until the brewer picks.
 */
export function DraftChoice() {
  const { t } = useTranslation();
  const { draftChoice } = useRecipeBuilder();
  if (!draftChoice) return null;
  return (
    <CalculatorScreen>
      <BuilderCard>
        <BuilderHeading>{t("mobileGuest.draftChoice.title")}</BuilderHeading>
        <BuilderText>{t("mobileGuest.draftChoice.body")}</BuilderText>
        <Button
          label={t("mobileGuest.draftChoice.guest")}
          onPress={() => draftChoice.keep("guest")}
          primary
        />
        <Button
          label={t("mobileGuest.draftChoice.account")}
          onPress={() => draftChoice.keep("account")}
        />
      </BuilderCard>
    </CalculatorScreen>
  );
}
