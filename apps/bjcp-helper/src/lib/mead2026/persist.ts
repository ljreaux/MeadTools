import { initialMead, type Mead2026 } from "./classify";
import { ingredientGroups, type Ingredient2026 } from "./styles";
import { ingredientNameKey } from "./ingredients";

export const storageKey = "bjcp-mead-helper:2026";
export const shareParam = "mead";

const textLimit = 2000;
const ingredientLimit = 100;

const choice = <T extends string>(
  value: unknown,
  options: readonly T[],
  fallback: T
): T => (options.includes(value as T) ? (value as T) : fallback);

const text = (value: unknown) =>
  typeof value === "string" ? value.slice(0, textLimit) : "";

// Saved and shared state comes from outside the app: keep only known fields
// and values, so an old or edited payload can't break the form.
export function parseMead(value: unknown): Mead2026 | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;

  const seen = new Set<string>();
  const ingredients: Ingredient2026[] = [];
  if (Array.isArray(raw.ingredients))
    for (const item of raw.ingredients.slice(0, ingredientLimit)) {
      if (!item || typeof item !== "object") continue;
      const { name, group } = item as Record<string, unknown>;
      if (
        typeof name !== "string" ||
        !name.trim() ||
        typeof group !== "string" ||
        !Object.hasOwn(ingredientGroups, group)
      )
        continue;
      const key = ingredientNameKey(name);
      if (seen.has(key)) continue;
      seen.add(key);
      ingredients.push({
        name: name.trim().slice(0, 200),
        group: group as Ingredient2026["group"]
      });
    }

  return {
    ingredients,
    sweetness: choice(
      raw.sweetness,
      ["Dry", "Semi-Sweet", "Sweet"],
      initialMead.sweetness
    ),
    carbonation: choice(
      raw.carbonation,
      ["Still", "Pétillant", "Sparkling"],
      initialMead.carbonation
    ),
    strength: choice(
      raw.strength,
      ["Hydromel", "Standard", "Sack"],
      initialMead.strength
    ),
    honey: text(raw.honey),
    character: choice(
      raw.character,
      ["regular", "bochet", "polish"],
      initialMead.character
    ),
    polishVariety: choice(
      raw.polishVariety,
      ["", "Czwórniak", "Trójniak", "Dwójniak", "Półtorak"],
      ""
    ),
    aging: choice(
      raw.aging,
      ["none", "background", "wood", "barrel"],
      initialMead.aging
    ),
    wood: text(raw.wood),
    barrelContents: text(raw.barrelContents),
    experimental: text(raw.experimental),
    heat: choice(raw.heat, ["", "Mild", "Medium", "Hot"], ""),
    allergens: text(raw.allergens)
  };
}

const toBase64Url = (value: string) => {
  let binary = "";
  for (const byte of new TextEncoder().encode(value))
    binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const fromBase64Url = (value: string) => {
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(
    Uint8Array.from(binary, (character) => character.charCodeAt(0))
  );
};

export const encodeMead = (mead: Mead2026) => toBase64Url(JSON.stringify(mead));

export function decodeMead(value: string): Mead2026 | null {
  try {
    return parseMead(JSON.parse(fromBase64Url(value)));
  } catch {
    return null;
  }
}

// The link keeps the mead in the URL fragment, which browsers don't send to
// the server.
export function shareUrl(mead: Mead2026, location: Location | URL) {
  const url = new URL(location.href);
  url.search = "";
  url.hash = `${shareParam}=${encodeMead(mead)}`;
  return url.toString();
}

export function readSharedMead(hash: string): Mead2026 | null {
  const value = new URLSearchParams(hash.replace(/^#/, "")).get(shareParam);
  return value ? decodeMead(value) : null;
}

export function loadSavedMead(storage: Storage | undefined): Mead2026 | null {
  try {
    const saved = storage?.getItem(storageKey);
    return saved ? parseMead(JSON.parse(saved)) : null;
  } catch {
    return null;
  }
}

export function saveMead(storage: Storage | undefined, mead: Mead2026) {
  try {
    storage?.setItem(storageKey, JSON.stringify(mead));
  } catch {
    // Storage can be full or blocked (private browsing); saving is optional.
  }
}
