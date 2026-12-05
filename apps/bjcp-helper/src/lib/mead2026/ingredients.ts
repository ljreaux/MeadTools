import {
  ingredientGroups,
  ingredients as bundledIngredients,
  type Ingredient2026,
  type IngredientGroup
} from "./styles";

export const ingredientNameKey = (name: string) =>
  name.normalize("NFKC").trim().toLowerCase();

// Reject an older response instead of treating its 2015 categories as 2026 rules.
export function normalizeSharedIngredients(payload: unknown): Ingredient2026[] {
  if (!Array.isArray(payload) || payload.length === 0)
    throw new Error("The shared ingredient list is empty or invalid.");
  const catalog = new Map<string, Ingredient2026>();
  for (const row of payload) {
    if (
      !row ||
      typeof row !== "object" ||
      typeof row.label !== "string" ||
      !row.label.trim() ||
      typeof row.value !== "string" ||
      !row.value.trim() ||
      !("category2026" in row)
    )
      throw new Error(
        "The shared ingredient list does not include 2026 classifications."
      );

    // These catalog records are represented by the helper's process controls.
    if (
      row.category2026 === "bochet" ||
      row.category2026 === "barrel" ||
      row.category2026 === null
    )
      continue;

    if (
      typeof row.category2026 !== "string" ||
      !Object.hasOwn(ingredientGroups, row.category2026)
    )
      throw new Error("Unrecognized 2026 ingredient group.");

    const name = row.label.trim();
    catalog.set(ingredientNameKey(name), {
      name,
      group: row.category2026 as IngredientGroup
    });
  }

  if (!catalog.size)
    throw new Error("No classified ingredients are available.");

  // Preserve basics such as malt/beer that the older catalog may not yet contain.
  // Shared names and classifications always win over bundled suggestions.
  for (const ingredient of bundledIngredients.filter(
    (ingredient) => ingredient.group === "malt" || ingredient.name === "Lactose"
  )) {
    const key = ingredientNameKey(ingredient.name);
    if (!catalog.has(key)) catalog.set(key, ingredient);
  }

  return [...catalog.values()].sort((a, b) =>
    a.name.localeCompare(b.name, "en")
  );
}

export async function fetchSharedIngredients(
  baseUrl: string,
  signal?: AbortSignal
): Promise<Ingredient2026[]> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, 5000);

  try {
    const response = await fetch(
      `${baseUrl.replace(/\/$/, "")}/api/bjcp-ingredients`,
      { signal: controller.signal }
    );
    if (!response.ok) throw new Error("Unable to load shared ingredients.");

    return normalizeSharedIngredients(await response.json());
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

// Searches for things the helper handles outside the ingredient list. Only
// shown when the search has no ingredient match.
const searchRedirects: [RegExp, string][] = [
  [
    /bochet|caramel|burnt honey|heated honey|toasted honey/i,
    "Caramelized honey is set under Process & character → Bochet."
  ],
  [
    /barrel|spirit[- ]soaked|\boak\b|\bwood\b|staves?\b|toast/i,
    "Wood and barrels are set under Process & character → Wood & barrel character."
  ],
  [
    /polish|czw[oó]rniak|tr[oó]jniak|dw[oó]jniak|p[oó][lł]torak/i,
    "Polish varieties are set under Process & character."
  ],
  [
    /smok|\bic(e|ed|ing)\b|freez|frozen|\bsour|brett|lacto|lambic|\bsake\b|koji|yeast|bacteria|kveik/i,
    "Processes and non-traditional yeasts or bacteria go in Experimental ingredients or process."
  ],
  [
    /\bhoney\b|\bwater\b/i,
    "Honey and water are assumed. List honey varieties under Entry details."
  ]
];

export function searchRedirect(query: string): string | null {
  const trimmed = query.trim();
  if (!trimmed) return null;
  return searchRedirects.find(([pattern]) => pattern.test(trimmed))?.[1] ?? null;
}
