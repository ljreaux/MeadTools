import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  compatibleQuantityUnits,
  inventoryCurrencyCodes,
  type QuantityUnit
} from "@meadtools/inventory-domain";

import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { CalculatorField } from "@/components/calculator-ui";
import { useApiClient } from "@/providers/app-providers";
import { BuilderAmountRow } from "@/recipes/builder-ui";
import { ChoiceMenu, UnitPicker } from "@/recipes/line-menu";

import type { PriceDraft } from "./price-draft";
import { StockLinkGroup, StockLinkRow, StockText } from "./stock-ui";
import { useInventoryChange } from "./use-inventory-change";

const commonCurrencies = ["USD", "EUR", "GBP", "CAD", "AUD", "NZD"];

export function CurrencyPicker({
  value,
  onChange,
  disabled
}: {
  value: string | null;
  onChange: (code: string) => void;
  disabled: boolean;
}) {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState("");
  const language = i18n.resolvedLanguage ?? i18n.language;
  const names =
    typeof Intl.DisplayNames === "function"
      ? new Intl.DisplayNames([language], { type: "currency" })
      : null;
  const label = (code: string) => {
    const name = names?.of(code);
    return name && name !== code ? `${code} · ${name}` : code;
  };
  const filter = search.trim().toLocaleLowerCase(language);
  const matches = filter
    ? inventoryCurrencyCodes()
        .filter((code) =>
          label(code).toLocaleLowerCase(language).includes(filter)
        )
        .slice(0, 8)
    : [];
  // Without currency names on the device, only codes can be searched.
  const searchLabel = t(
    names
      ? "inventoryCosts.currencySearch"
      : "mobileInventory.currencyCodeSearch"
  );
  const choose = (code: string) => {
    onChange(code);
    setSearch("");
  };
  return (
    <CalculatorField label={t("inventoryCosts.currency")}>
      <ChoiceMenu
        label={t("inventoryCosts.currency")}
        placeholder={t("mobileInventory.chooseCurrency")}
        disabled={disabled}
        options={[...new Set([...(value ? [value] : []), ...commonCurrencies])]}
        value={value}
        onChange={choose}
        optionLabel={label}
      />
      <TextField
        accessibilityLabel={searchLabel}
        placeholder={searchLabel}
        autoCorrect={false}
        value={search}
        onChangeText={setSearch}
        editable={!disabled}
      />
      {matches.length ? (
        <StockLinkGroup>
          {matches.map((code, index) => (
            <StockLinkRow
              key={code}
              first={index === 0}
              label={label(code)}
              disabled={disabled}
              onPress={() => choose(code)}
            />
          ))}
        </StockLinkGroup>
      ) : filter ? (
        <StockText kind="muted">{t("mobileInventory.noCurrencies")}</StockText>
      ) : null}
    </CalculatorField>
  );
}

/**
 * What was paid for stock. A brewer without an inventory currency chooses it
 * here, so the form they started stays open.
 */
export function StockPriceFields({
  currency,
  stockUnit,
  draft,
  required,
  disabled,
  warning,
  onChange
}: {
  currency: string | null;
  stockUnit: QuantityUnit;
  draft: PriceDraft;
  required: boolean;
  disabled: boolean;
  warning?: string | null;
  onChange: (value: PriceDraft) => void;
}) {
  const { t } = useTranslation();
  const units: readonly QuantityUnit[] = compatibleQuantityUnits(stockUnit);
  const currentUnit = units.includes(draft.perUnit) ? draft.perUnit : stockUnit;
  if (!currency)
    return <CurrencySetup disabled={disabled} required={required} />;
  const paidLabel = `${t(required ? "inventoryCosts.priceRequired" : "inventoryCosts.priceOptional")} · ${currency}`;
  return (
    <>
      <CalculatorField
        label={paidLabel}
        hint={t("inventoryCosts.priceHelp")}
        warning={warning}
      >
        <TextField
          accessibilityLabel={`${t("inventoryCosts.pricePaid")} (${currency})`}
          inputMode="decimal"
          value={draft.amount}
          invalid={Boolean(warning)}
          placeholder={t("inventoryCosts.pricePaid")}
          editable={!disabled}
          onChangeText={(amount) => onChange({ ...draft, amount })}
        />
      </CalculatorField>
      {required || draft.amount.trim() ? (
        <CalculatorField
          label={t("inventoryCosts.priceFor")}
          hint={t(
            required
              ? "inventoryCosts.valuationHelp"
              : "inventoryCosts.perDefaultHelp"
          )}
        >
          <BuilderAmountRow
            field={
              <TextField
                accessibilityLabel={t("inventoryCosts.priceFor")}
                inputMode="decimal"
                value={draft.perAmount}
                editable={!disabled}
                onChangeText={(perAmount) => onChange({ ...draft, perAmount })}
              />
            }
            unit={
              <UnitPicker
                label={t("inventoryCosts.priceUnit")}
                options={units}
                value={currentUnit}
                onChange={(perUnit) => {
                  if (!disabled) onChange({ ...draft, perUnit });
                }}
                optionLabel={(unit) => t(`inventory.units.${unit}`)}
              />
            }
          />
        </CalculatorField>
      ) : null}
    </>
  );
}

function CurrencySetup({
  disabled,
  required
}: {
  disabled: boolean;
  required: boolean;
}) {
  const { t } = useTranslation();
  const api = useApiClient();
  const change = useInventoryChange("costs");
  const [open, setOpen] = useState(required);
  const [chosen, setChosen] = useState<string | null>(null);
  // The price fields replace this once the saved currency has loaded.
  const save = (currency: string | null) => {
    if (currency) setChosen(currency);
    void change.save(
      currency ? () => api.updateInventoryCurrency({ currency }) : null,
      () => undefined,
      () => undefined
    );
  };

  return (
    <CalculatorField
      label={t(
        required
          ? "inventoryCosts.priceRequired"
          : "inventoryCosts.priceOptional"
      )}
      hint={open ? t("inventoryCosts.currencyFirstHelp") : undefined}
      warning={change.error}
    >
      {change.retryOnly ? (
        <Button
          label={t("equipment.retry")}
          onPress={() => save(null)}
          disabled={disabled || change.busy}
        />
      ) : open ? (
        <CurrencyPicker
          value={change.error ? null : chosen}
          onChange={save}
          disabled={disabled || change.busy}
        />
      ) : (
        <Button
          label={t("inventoryCosts.currencyChoose")}
          onPress={() => setOpen(true)}
          disabled={disabled}
        />
      )}
    </CalculatorField>
  );
}
