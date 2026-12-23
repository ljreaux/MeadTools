import type { ReactNode } from "react";
import { ActivityIndicator } from "react-native";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/button";
import { FormActions } from "@/components/form";
import { StockCard, StockText } from "./stock-ui";
import { numberFormat } from "@/number-format";

export function CollectionGate({
  pending,
  error,
  allowed,
  retry,
  children
}: {
  pending: boolean;
  error: boolean;
  allowed: boolean;
  retry: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  if (error)
    return (
      <StockCard>
        <StockText kind="error">{t("inventory.loadError")}</StockText>
        <Button label={t("equipment.retry")} onPress={retry} />
      </StockCard>
    );
  if (pending)
    return <ActivityIndicator accessibilityLabel={t("inventory.loading")} />;
  if (!allowed)
    return (
      <StockCard>
        <StockText kind="heading">{t("inventory.access.title")}</StockText>
        <StockText>{t("mobileInventory.premium")}</StockText>
      </StockCard>
    );
  return children;
}

/** Shown above data that could not be refreshed, such as while offline. */
export function StaleNotice({ retry }: { retry: () => void }) {
  const { t } = useTranslation();
  return (
    <StockCard>
      <StockText kind="muted">{t("mobileInventory.staleNotice")}</StockText>
      <Button label={t("equipment.retry")} onPress={retry} />
    </StockCard>
  );
}

export function CollectionSave({
  busy,
  retryOnly,
  error,
  label,
  onSave,
  onCancel,
  saveDisabled
}: {
  busy: boolean;
  retryOnly: boolean;
  error: string | null;
  label: string;
  onSave: () => void;
  onCancel?: () => void;
  saveDisabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <>
      {error ? <StockText kind="error">{error}</StockText> : null}
      <FormActions
        label={t(
          busy ? "equipment.saving" : retryOnly ? "equipment.retry" : label
        )}
        onSave={onSave}
        onCancel={onCancel}
        busy={busy}
        disabled={saveDisabled}
      />
    </>
  );
}

export function useBottleLabel() {
  const { t, i18n } = useTranslation();
  const number = numberFormat(i18n.language, { maximumFractionDigits: 6 });
  return (bottle: {
    size_liters: number;
    display_size?: { value: number; unit: string } | null;
  }) => {
    const size = bottle.display_size ?? {
      value: bottle.size_liters,
      unit: "L"
    };
    return `${number.format(size.value)} ${t(`inventory.units.${size.unit}`)}`;
  };
}
