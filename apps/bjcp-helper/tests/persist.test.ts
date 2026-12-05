import { describe, expect, test } from "vitest";
import { initialMead, type Mead2026 } from "../src/lib/mead2026/classify";
import {
  decodeMead,
  encodeMead,
  loadSavedMead,
  parseMead,
  readSharedMead,
  saveMead,
  shareUrl,
  storageKey
} from "../src/lib/mead2026/persist";

const mead: Mead2026 = {
  ...initialMead,
  ingredients: [
    { name: "Pear", group: "pome" },
    { name: "Vanilla", group: "spice" }
  ],
  sweetness: "Semi-Sweet",
  character: "polish",
  polishVariety: "Półtorak",
  honey: "Gryczany — buckwheat",
  aging: "background",
  wood: "Dąb (oak)"
};

class MemoryStorage {
  values = new Map<string, string>();
  getItem = (key: string) => this.values.get(key) ?? null;
  setItem = (key: string, value: string) => void this.values.set(key, value);
}

describe("saved and shared meads", () => {
  test("share links round-trip, including non-ASCII text", () => {
    const url = shareUrl(mead, new URL("https://example.test/helper/?x=1#old"));

    expect(url.startsWith("https://example.test/helper/#mead=")).toBe(true);
    expect(readSharedMead(new URL(url).hash)).toEqual(mead);
    expect(decodeMead(encodeMead(mead))).toEqual(mead);
  });

  test("browser storage round-trips and tolerates missing or blocked storage", () => {
    const storage = new MemoryStorage() as unknown as Storage;
    saveMead(storage, mead);
    expect(loadSavedMead(storage)).toEqual(mead);
    expect(loadSavedMead(undefined)).toBeNull();

    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("full");
      }
    } as unknown as Storage;
    expect(() => saveMead(blocked, mead)).not.toThrow();
    expect(loadSavedMead(blocked)).toBeNull();

    const corrupt = new MemoryStorage();
    corrupt.setItem(storageKey, "{not json");
    expect(loadSavedMead(corrupt as unknown as Storage)).toBeNull();
  });

  test("invalid links and values fall back safely", () => {
    expect(readSharedMead("")).toBeNull();
    expect(readSharedMead("#mead=%%%")).toBeNull();
    expect(readSharedMead("#other=1")).toBeNull();
    expect(parseMead(null)).toBeNull();
    expect(parseMead([])).toBeNull();

    const parsed = parseMead({
      sweetness: "Very sweet",
      character: "viking",
      polishVariety: "Szóstak",
      heat: "Volcanic",
      honey: 42,
      experimental: "x".repeat(5000),
      ingredients: [
        { name: "Pear", group: "pome" },
        { name: "pear ", group: "pome" },
        { name: "Mystery", group: "unknown" },
        { name: "", group: "spice" },
        "Vanilla"
      ]
    });

    expect(parsed).toMatchObject({
      sweetness: initialMead.sweetness,
      character: "regular",
      polishVariety: "",
      heat: "",
      honey: "",
      ingredients: [{ name: "Pear", group: "pome" }]
    });
    expect(parsed?.experimental).toHaveLength(2000);
  });
});

test("Copy link transfers a Unicode form by changing only the origin", () => {
  const original = new URL(shareUrl(mead, new URL("https://bjcp-mead-style-helper.netlify.app")));
  const destination = new URL("https://style-help.meadtools.com");
  destination.hash = original.hash;
  expect(readSharedMead(destination.hash)).toEqual(mead);
  expect(destination.hash).toBe(original.hash);
});
