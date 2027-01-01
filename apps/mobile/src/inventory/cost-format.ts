import { useTranslation } from "react-i18next";
import { numberFormat } from "@/number-format";

/** Money across the app: recipe, brew and inventory costs read the same. */
export function useCostFormat() {
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;

  /** "$0.18"; amounts under a cent keep two digits so they don't read as zero. */
  function shortUnitCost(amount: number, currency: string) {
    if (amount === 0 || amount >= 0.01) return money(amount, currency);
    return numberFormat(locale, {
      style: "currency",
      currency,
      maximumSignificantDigits: 2
    }).format(amount);
  }

  function money(amount: number, currency: string, unitCost = false) {
    const base = numberFormat(locale, { style: "currency", currency });
    if (!unitCost) return base.format(amount);
    return numberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: Math.max(
        amount > 0 && amount < 0.0001 ? 10 : 4,
        base.resolvedOptions().maximumFractionDigits ?? 2
      )
    }).format(amount);
  }

  const quantity = numberFormat(locale, { maximumFractionDigits: 6 });
  return {
    money,
    shortUnitCost,
    number: (value: number) => quantity.format(value)
  };
}
