import { isDeepStrictEqual } from "node:util";

const asJson = (value: unknown) =>
  value == null ? null : (JSON.parse(JSON.stringify(value)) as unknown);

/**
 * The saved recipe a repeated save already made: same content as `dataV2`.
 * Callers pass candidates that already match in name and sharing.
 */
export function findRepeatedRecipe<T extends { dataV2: unknown }>(
  dataV2: unknown,
  candidates: readonly T[]
): T | null {
  const sent = asJson(dataV2);
  if (sent === null) return null;
  return (
    candidates.find((recipe) =>
      isDeepStrictEqual(asJson(recipe.dataV2), sent)
    ) ?? null
  );
}
