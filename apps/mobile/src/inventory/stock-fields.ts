import type {
  CatalogReference,
  QuantityUnit
} from "@meadtools/inventory-domain";
import { quantityUnitSchema } from "@meadtools/inventory-domain";

import { parseDecimalInput } from "../outbox/gravity-entry-form";
import type { StockAction, StockCategory, StockDraft } from "./stock-draft";

export type AmountError = "amount" | "positive" | "precision" | "whole";

/** Why an amount can't be saved, or null. A count can be zero; a change can't. */
export function amountError(
  text: string,
  { whole, allowZero }: { whole: boolean; allowZero: boolean }
): AmountError | null {
  if (!text.trim()) return "amount";
  const value = parseDecimalInput(text);
  if (value === null || value < 0) return "precision";
  if (value === 0 && !allowZero) return "positive";
  if (whole && !Number.isInteger(value)) return "whole";
  return value === Math.round(value * 1_000_000) / 1_000_000
    ? null
    : "precision";
}

/** The fields a stock form still needs, each named where it is on the form. */
export function stockFieldErrors(
  action: StockAction,
  draft: StockDraft
): { name: boolean; amount: AmountError | null } {
  return {
    name: (action === "add" || action === "details") && !draft.name.trim(),
    amount:
      action === "details" || action === "set_unit_cost"
        ? null
        : amountError(draft.amount, {
            whole: draft.category === "packaging",
            allowZero:
              action === "correction" ||
              action === "reconcile" ||
              action === "add"
          })
  };
}

/** Units brewers buy each kind of stock in, by measurement system; the rest follow. */
const commonUnits: Record<
  Exclude<StockCategory, "packaging">,
  { metric: QuantityUnit[]; us: QuantityUnit[] }
> = {
  honey: { metric: ["kg", "g", "L"], us: ["lb", "oz", "gal"] },
  fruit: { metric: ["kg", "g", "L", "mL"], us: ["lb", "oz", "gal", "fl_oz"] },
  yeast: { metric: ["g", "units"], us: ["g", "units"] },
  additive: { metric: ["g", "units", "mL"], us: ["g", "oz", "units", "tsp"] }
};

/** Every unit for a kind of stock, likely ones first. */
export function stockUnits(
  category: StockCategory,
  metric: boolean
): readonly QuantityUnit[] {
  if (category === "packaging") return ["units"];
  const common = commonUnits[category][metric ? "metric" : "us"];
  return [
    ...common,
    ...quantityUnitSchema.options.filter((unit) => !common.includes(unit))
  ];
}

const isJuice = (name: string) => /juice|saft/i.test(name);

/**
 * The unit already used most for this kind of stock, or the likeliest one.
 * Juice is poured and whole fruit is weighed, so each follows its own kind.
 */
export function suggestedStockUnit(
  category: StockCategory,
  name: string,
  stock: readonly {
    name: string;
    category: StockCategory;
    quantity: { unit: QuantityUnit };
  }[],
  metric: boolean
): QuantityUnit {
  const uses = new Map<QuantityUnit, number>();
  for (const item of stock) {
    if (
      item.category !== category ||
      (category === "fruit" && isJuice(item.name) !== isJuice(name))
    )
      continue;
    uses.set(item.quantity.unit, (uses.get(item.quantity.unit) ?? 0) + 1);
  }
  const [most] = [...uses].sort((a, b) => b[1] - a[1]);
  if (!most && category === "fruit" && isJuice(name))
    return metric ? "L" : "gal";
  return most?.[0] ?? stockUnits(category, metric)[0];
}

export type StockChoice = {
  id: string;
  name: string;
  category: Exclude<StockCategory, "packaging">;
  reference: CatalogReference;
};

/** The kind of stock a catalog ingredient usually is; the brewer can change it. */
export function ingredientStockCategory(
  name: string,
  category: string
): "honey" | "fruit" | "additive" {
  if (/\bhoney\b/i.test(name)) return "honey";
  return ["fruit", "juice", "dried fruit", "vegetable"].includes(
    category.toLowerCase()
  )
    ? "fruit"
    : "additive";
}

/** Whether a catalog link still makes sense after the brewer changes the category. */
export function linkFitsCategory(
  reference: CatalogReference | null,
  category: StockCategory
) {
  if (!reference) return true;
  if (category === "packaging") return false;
  if (category === "yeast") return reference.catalog === "yeast";
  if (category === "additive") return reference.catalog !== "yeast";
  return reference.catalog === "ingredient";
}
