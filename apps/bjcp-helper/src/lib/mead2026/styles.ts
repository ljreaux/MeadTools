import { bjcpStyles, type BjcpStyleCode } from "@meadtools/bjcp-domain";

// Original helper summaries of the BJCP 2026 Mead Style Guidelines.
// Source: https://www.bjcp.org/style/2026/mead/ (and ?pg=2).

export const styles = {
  M1A: {
    name: "Dry Mead",
    description:
      "Traditional mead with minimal perceived sweetness and a dry wine-like balance."
  },
  M1B: {
    name: "Semi-Sweet Mead",
    description:
      "Traditional mead with noticeable honey sweetness balanced by acidity and tannin."
  },
  M1C: {
    name: "Sweet Mead",
    description:
      "Traditional mead with prominent sweetness and a balanced dessert-wine character."
  },
  M2A: {
    name: "Cyser",
    description:
      "Mead with pome fruit: apples, pears, quince, or a combination of these."
  },
  M2B: {
    name: "Pyment",
    description:
      "Mead with wine or table grapes, including red, white, and rosé versions."
  },
  M2C: {
    name: "Berry Mead",
    description:
      "Mead with one or more berries, using culinary fruit groupings."
  },
  M2D: {
    name: "Stone Fruit Mead",
    description:
      "Mead with stone fruit such as cherry, plum, peach, apricot, or mango."
  },
  M2E: {
    name: "Other Fruit Mead",
    description:
      "Mead with other fruit, or fruit combined across the preceding fruit groups."
  },
  M3A: {
    name: "Metheglin",
    description:
      "Mead with perceivable herbs or spices, including tea, coffee, chocolate, nuts, and citrus zest."
  },
  M3B: {
    name: "Vegetable Mead",
    description:
      "Mead with at least one vegetable, optionally with herbs or spices. Includes rhubarb, pumpkin, and chile peppers."
  },
  M3C: {
    name: "Fruit and Spice Mead",
    description: "Mead combining fruit with herbs, spices, or vegetables."
  },
  M4A: {
    name: "Braggot",
    description:
      "Mead with a malt or beer component. Hops are allowed; other specialty additions lead to Experimental Mead."
  },
  M4B: {
    name: "Bochet",
    description:
      "Mead with noticeable caramelized honey character. Fruit and spices may support the bochet at a background level."
  },
  M4C: {
    name: "Polish Mead",
    description:
      "A specified Polish variety with traditional ingredients, ratios, maturation, and distinctive Polish character."
  },
  M4D: {
    name: "Wood-Aged Mead",
    description:
      "A qualifying base mead with wood character above a background level."
  },
  M4E: {
    name: "Barrel-Aged Mead",
    description:
      "Mead with noticeable character from both wood and the previous contents of a used barrel or wood product."
  },
  M4F: {
    name: "Experimental Mead",
    description:
      "Mead with ingredients, processes, or combinations that do not fit an established style. Explain the experimental nature."
  }
} as const;

export type StyleCode = BjcpStyleCode;

export const styleLink = (code: StyleCode) => bjcpStyles[code].url;

export const ingredientGroups = {
  pome: "Pome fruit",
  grape: "Grapes",
  berry: "Berries",
  stone: "Stone fruit",
  fruit: "Other fruit",
  spice: "Herbs / spices",
  vegetable: "Vegetables",
  malt: "Malt / beer",
  hops: "Hops",
  experimental: "Other / experimental"
} as const;

export type IngredientGroup = keyof typeof ingredientGroups;

export type Ingredient2026 = { name: string; group: IngredientGroup };

const groups: Partial<Record<IngredientGroup, string[]>> = {
  pome: ["Apple", "Pear", "Quince"],
  grape: ["Grape"],
  berry: [
    "Raspberry",
    "Blueberry",
    "Blackberry",
    "Strawberry",
    "Black currant",
    "Cranberry",
    "Elderberry"
  ],
  stone: ["Cherry", "Plum", "Peach", "Apricot", "Mango"],
  fruit: [
    "Orange",
    "Lemon",
    "Pineapple",
    "Banana",
    "Fig",
    "Dates",
    "Raisins",
    "Pomegranate",
    "Passion fruit"
  ],
  spice: [
    "Vanilla",
    "Cinnamon",
    "Ginger",
    "Rose hips",
    "Rose petals",
    "Coffee",
    "Chocolate",
    "Coconut",
    "Tea (for flavor)",
    "Orange zest",
    "Lemon zest"
  ],
  vegetable: ["Rhubarb", "Pumpkin", "Chile pepper"],
  malt: ["Malt", "Malt extract", "Beer"],
  hops: ["Hops"],
  experimental: [
    "Maple syrup",
    "Molasses",
    "Agave nectar",
    "Brown sugar",
    "Lactose",
    "Distilled spirits"
  ]
};

export const ingredients: Ingredient2026[] = Object.entries(groups).flatMap(
  ([group, names]) =>
    names.map((name) => ({ name, group: group as IngredientGroup }))
);

// M4C vital statistics. Strength and carbonation (still) are assumed from the
// variety; sweetness must still be declared, so `sweetness` is only the
// variety's typical level ("roughly" semi-sweet or sweet, per the guidelines,
// and above 1.065 FG for Dwójniak and Półtorak).
export const polishVarieties = {
  Czwórniak: {
    ratio: "1:3",
    minAge: "9 months",
    abv: "9–12%",
    fg: "1.012–1.033",
    strength: "Standard",
    sweetness: "Semi-Sweet"
  },
  Trójniak: {
    ratio: "1:2",
    minAge: "1 year",
    abv: "12–15%",
    fg: "1.024–1.045",
    strength: "Standard or Sack",
    sweetness: "Sweet"
  },
  Dwójniak: {
    ratio: "1:1",
    minAge: "2 years",
    abv: "15–18%",
    fg: "1.065–1.089",
    strength: "Sack",
    sweetness: "Sweet"
  },
  Półtorak: {
    ratio: "1:0.5",
    minAge: "3 years",
    abv: "15–18%",
    fg: "1.150–1.170",
    strength: "Sack",
    sweetness: "Sweet"
  }
} as const;

export type PolishVariety = keyof typeof polishVarieties;

export const polishVariety = (name: string) =>
  Object.hasOwn(polishVarieties, name)
    ? polishVarieties[name as PolishVariety]
    : null;
