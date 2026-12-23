import {
  bjcpPolishVarieties,
  bjcpStyles,
  type BjcpGroup,
  type BjcpStyleCode
} from "@meadtools/bjcp-domain";

// Original helper summaries of the BJCP 2026 Mead Style Guidelines.
// Source: https://www.bjcp.org/style/2026/mead/ (and ?pg=2).

const descriptions: Record<BjcpStyleCode, string> = {
  M1A:
    "Traditional mead with minimal perceived sweetness and a dry wine-like balance.",
  M1B:
    "Traditional mead with noticeable honey sweetness balanced by acidity and tannin.",
  M1C:
    "Traditional mead with prominent sweetness and a balanced dessert-wine character.",
  M2A:
    "Mead with pome fruit: apples, pears, quince, or a combination of these.",
  M2B:
    "Mead with wine or table grapes, including red, white, and rosé versions.",
  M2C:
    "Mead with one or more berries, using culinary fruit groupings.",
  M2D:
    "Mead with stone fruit such as cherry, plum, peach, apricot, or mango.",
  M2E:
    "Mead with other fruit, or fruit combined across the preceding fruit groups.",
  M3A:
    "Mead with perceivable herbs or spices, including tea, coffee, chocolate, nuts, and citrus zest.",
  M3B:
    "Mead with at least one vegetable, optionally with herbs or spices. Includes rhubarb, pumpkin, and chile peppers.",
  M3C:
    "Mead combining fruit with herbs, spices, or vegetables.",
  M4A:
    "Mead with a malt or beer component. Hops are allowed; other specialty additions lead to Experimental Mead.",
  M4B:
    "Mead with noticeable caramelized honey character. Fruit and spices may support the bochet at a background level.",
  M4C:
    "A specified Polish variety with traditional ingredients, ratios, maturation, and distinctive Polish character.",
  M4D:
    "A qualifying base mead with wood character above a background level.",
  M4E:
    "Mead with noticeable character from both wood and the previous contents of a used barrel or wood product.",
  M4F:
    "Mead with ingredients, processes, or combinations that do not fit an established style. Explain the experimental nature."
};

export const styles = Object.fromEntries(
  Object.values(bjcpStyles).map(({ code, name }) => [
    code,
    { name, description: descriptions[code] }
  ])
) as Record<BjcpStyleCode, { name: string; description: string }>;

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
} as const satisfies Record<BjcpGroup, string>;

export type IngredientGroup = BjcpGroup;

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

const limits = (variety: keyof typeof bjcpPolishVarieties) => {
  const { water, age, min, max } = bjcpPolishVarieties[variety];
  return {
    ratio: `1:${water}`,
    minAge: age < 12 ? `${age} months` : age === 12 ? "1 year" : `${age / 12} years`,
    abv: `${min}–${max}%`
  };
};

// M4C vital statistics. Strength and carbonation (still) are assumed from the
// variety; sweetness must still be declared, so `sweetness` is only the
// variety's typical level ("roughly" semi-sweet or sweet, per the guidelines,
// and above 1.065 FG for Dwójniak and Półtorak).
export const polishVarieties = {
  Czwórniak: {
    ...limits("czworniak"),
    fg: "1.012–1.033",
    strength: "Standard",
    sweetness: "Semi-Sweet"
  },
  Trójniak: {
    ...limits("trojniak"),
    fg: "1.024–1.045",
    strength: "Standard or Sack",
    sweetness: "Sweet"
  },
  Dwójniak: {
    ...limits("dwojniak"),
    fg: "1.065–1.089",
    strength: "Sack",
    sweetness: "Sweet"
  },
  Półtorak: {
    ...limits("poltorak"),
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
