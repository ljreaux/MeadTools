/**
 * `evaluate_recipe` reports gravity, ABV and pH inputs back as what the recipe
 * claims or the brewer measured. The model has filled in numbers nobody gave,
 * so one that isn't in the conversation is removed before the check runs.
 */

const gravityAndAbvFields = [
  "primaryOg",
  "fermentationFg",
  "primaryAbvPercent",
  "finishedAbvPercent",
] as const;

export function withoutUnstatedRecipeValues(
  input: unknown,
  conversation: readonly string[],
): { input: unknown; removed: string[] } {
  if (!isRecord(input)) return { input, removed: [] };
  const stated = statedNumbers(conversation);
  const removed: string[] = [];
  const result: Record<string, unknown> = { ...input };

  for (const group of ["claims", "measurements"] as const) {
    const values = result[group];
    if (!isRecord(values)) continue;
    const kept = { ...values };
    for (const field of gravityAndAbvFields) {
      const value = kept[field];
      const number = isRecord(value) ? value.value : value;
      if (typeof number !== "number" || isStated(number, stated)) continue;
      delete kept[field];
      removed.push(`${group}.${field}`);
    }
    result[group] = kept;
  }

  if (Array.isArray(result.stabilizers)) {
    result.stabilizers = result.stabilizers.map((scenario, index) => {
      if (!isRecord(scenario)) return scenario;
      const kept = { ...scenario };
      if (typeof kept.ph === "number" && !isStated(kept.ph, stated)) {
        delete kept.ph;
        removed.push(`stabilizers[${index}].ph`);
      }
      // An ABV marked as an assumption is reported as one, so it can stay.
      if (
        typeof kept.abvPercent === "number" &&
        (kept.abvSource === "measurement" ||
          kept.abvSource === "recipeClaim") &&
        !isStated(kept.abvPercent, stated)
      ) {
        delete kept.abvPercent;
        delete kept.abvSource;
        removed.push(`stabilizers[${index}].abvPercent`);
      }
      return kept;
    });
  }
  return { input: result, removed };
}

/**
 * Recipes often say "water to 1 gallon" and give no amount. Leaving that water
 * out makes the gravity far too high, and the model repeats it even when warned.
 * This returns the message to send instead of the result when the batch isn't
 * full and its water is missing. Recipes made without water are left alone: ones
 * that say so, and ones with juice or another measured liquid and no mention of
 * water.
 */
export function missingWaterMessage(
  input: unknown,
  execution: unknown,
  conversation: readonly string[],
): string | undefined {
  if (!isRecord(execution) || !isRecord(execution.result)) return undefined;
  if (!isRecord(input) || !Array.isArray(input.ingredients)) return undefined;
  if (input.ingredients.some(isWater)) return undefined;
  const text = conversation.join("\n");
  if (saysNoWater.test(text)) return undefined;
  const mentionsWater = /water|wasser/i.test(text);
  if (!mentionsWater && input.ingredients.some(isMeasuredLiquid))
    return undefined;
  const { comparisons } = execution.result;
  if (!Array.isArray(comparisons)) return undefined;
  const primary = comparisons.find(
    (row) =>
      isRecord(row) && row.field === "volume" && row.stage === "primary",
  );
  if (
    !isRecord(primary) ||
    typeof primary.claimed !== "number" ||
    typeof primary.reference !== "number" ||
    primary.reference >= primary.claimed * 0.95
  )
    return undefined;
  const missing = (primary.claimed - primary.reference).toFixed(2);
  const start = `No gravity or ABV yet: the listed ingredients fill only ${primary.reference.toFixed(2)} L of the ${primary.claimed.toFixed(2)} L batch, and no water is listed.`;
  return mentionsWater
    ? `${start} If the recipe is filled up with water, run this again with ${missing} L of water added in primary, and tell the brewer that amount is worked out. If the water it mentions isn't for that, such as water for rehydrating yeast, run this again without the primary volume claim.`
    : `${start} The recipe doesn't mention water, so don't add any. Ask the brewer whether it's topped up with water, and give no gravity or ABV until they answer.`;
}

const saysNoWater =
  /\b(?:no|without(?:\s+any)?|zero)[\s-]+(?:added\s+)?water\b|\b(?:ohne|kein(?:e|en|em|er)?)\s+(?:zusätzliches\s+)?wasser\b/i;

function isMeasuredLiquid(ingredient: unknown): boolean {
  return (
    isRecord(ingredient) &&
    ingredient.stage === "primary" &&
    isRecord(ingredient.amount) &&
    ingredient.amount.kind === "volume"
  );
}

function isWater(ingredient: unknown): boolean {
  return (
    isRecord(ingredient) &&
    ingredient.stage === "primary" &&
    (/water|wasser/i.test(String(ingredient.name)) ||
      (ingredient.brix === 0 &&
        isRecord(ingredient.amount) &&
        ingredient.amount.kind === "volume"))
  );
}

function statedNumbers(conversation: readonly string[]): number[] {
  return conversation.flatMap((text) =>
    // German uses a decimal comma, and brewers also write 1.105 as 1105.
    (text.match(/\d*[.,]?\d+/g) ?? []).flatMap((match) => {
      const number = Number(match.replace(",", "."));
      return number >= 900 && number <= 1600
        ? [number, number / 1000]
        : [number];
    }),
  );
}

function isStated(value: number, stated: readonly number[]): boolean {
  return stated.some((number) => Math.abs(number - value) < 1e-6);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
