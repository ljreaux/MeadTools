import { useTranslation } from "react-i18next";

import { Button } from "@/components/button";
import { useSession } from "@/providers/app-providers";

import { StockCard, StockText } from "./stock-ui";

/** Inventory that could not load: try again, or sign in again once the session has expired. */
export function InventoryLoadError({ retry }: { retry: () => void }) {
  const { t } = useTranslation();
  const { sessionExpired, signOut } = useSession();
  return (
    <StockCard>
      <StockText kind="error">
        {t(
          sessionExpired
            ? "mobileBrews.sessionExpiredTitle"
            : "inventory.loadError"
        )}
      </StockText>
      {sessionExpired ? (
        <Button
          label={t("mobileBrews.signInAgain")}
          onPress={() => void signOut({ expired: true })}
        />
      ) : (
        <Button label={t("equipment.retry")} onPress={retry} />
      )}
    </StockCard>
  );
}
