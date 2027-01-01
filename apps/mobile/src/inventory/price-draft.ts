import {
  compatibleQuantityUnits,
  purchasePriceSchema,
  type PurchasePrice,
  type Quantity,
  type QuantityUnit
} from "@meadtools/inventory-domain";

import { parseDecimalInput } from "../outbox/gravity-entry-form";

export type PriceDraft = { amount: string; perAmount: string; perUnit: QuantityUnit };

export function parseStockPrice(
  draft: PriceDraft, currency: string | null, stockUnit: QuantityUnit, received: Quantity | null
): PurchasePrice | null | "invalid" {
  if (!draft.amount.trim()) return null;
  const units = compatibleQuantityUnits(stockUnit);
  const unit = units.includes(draft.perUnit) ? draft.perUnit : stockUnit;
  const parsed = purchasePriceSchema.safeParse({
    amount: parseDecimalInput(draft.amount),
    currency,
    per: draft.perAmount.trim() ? { value: parseDecimalInput(draft.perAmount), unit } : received
  });
  return parsed.success ? parsed.data : "invalid";
}
