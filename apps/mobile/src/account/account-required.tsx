import { router } from "expo-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/button";
import { CalculatorScreen } from "@/components/calculator-ui";
import { StockCard, StockText } from "@/inventory/stock-ui";
import { useSession } from "@/providers/app-providers";

/** What an account is needed for, which picks the explanation shown. */
export type AccountArea =
  | "account"
  | "brews"
  | "chat"
  | "hydrometers"
  | "inventory"
  | "recipeDraft"
  | "recipes"
  | "saveRecipe";

/** Opens sign-in over the current screen; it closes back to it. */
export const openSignIn = () => router.push("/sign-in");

/**
 * Shows its children only to a signed-in account, and otherwise what the area
 * is for with a way to sign in. The screen stays where it is, so it opens as
 * soon as sign-in closes, also when a link opened it.
 */
export function AccountRequired({
  area,
  children
}: {
  area: AccountArea;
  children: ReactNode;
}) {
  const { session } = useSession();
  return session ? (
    children
  ) : (
    <CalculatorScreen>
      <SignInCard area={area} />
    </CalculatorScreen>
  );
}

/** The explanation and sign-in buttons on their own, for part of a screen. */
export function SignInCard({ area }: { area: AccountArea }) {
  const { t } = useTranslation();
  return (
    <StockCard>
      <StockText kind="heading">
        {t(`mobileGuest.areas.${area}.title`)}
      </StockText>
      <StockText>{t(`mobileGuest.areas.${area}.body`)}</StockText>
      <Button label={t("mobileGuest.signIn")} onPress={openSignIn} primary />
      <Button
        label={t("mobileAuth.createAccount")}
        onPress={() => router.push("/sign-in/sign-up", { withAnchor: true })}
      />
    </StockCard>
  );
}
