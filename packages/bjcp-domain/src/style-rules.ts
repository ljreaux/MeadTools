import type { BjcpGroup, BjcpStyleCode } from "./styles";

/**
 * The 2026 rules that pick a style, shared by the helper's form
 * (`classifyMead` in `apps/bjcp-helper`) and `classifyBjcpMead`, which the API,
 * chat and MCP use. Each caller turns its own input into these facts and writes
 * its own questions and explanations.
 */
export type BjcpStyleFacts = {
    /** Groups of the additions that can be perceived. */
    groups: ReadonlySet<BjcpGroup>;
    /** Something else already makes the mead experimental, such as a process. */
    experimental: boolean;
    /** The brewer says it is a traditional Polish mead. */
    polish: boolean;
    caramelizedHoney: boolean;
    /** Fruit or spice stands out from the caramelized honey instead of supporting it. */
    prominentBochetAddition: boolean;
    sweetness: "dry" | "semi_sweet" | "sweet" | null;
};

export const bjcpFruitGroups = ["pome", "grape", "berry", "stone", "fruit"] as const satisfies readonly BjcpGroup[];

const fruitStyles = { pome: "M2A", grape: "M2B", berry: "M2C", stone: "M2D", fruit: "M2E" } as const;
const traditionalStyles = { dry: "M1A", semi_sweet: "M1B", sweet: "M1C" } as const;

/** The style before wood or barrel aging. Null when only sweetness is left to decide it. */
export function selectBjcpBaseStyle(facts: BjcpStyleFacts): BjcpStyleCode | null {
    const has = (group: BjcpGroup) => facts.groups.has(group);
    const fruit = bjcpFruitGroups.filter(has);
    const spiceOrVegetable = has("spice") || has("vegetable");

    if (facts.experimental || has("experimental")) return "M4F";
    if (has("malt")) {
        // A braggot takes hops, but no other specialty addition or honey character.
        return fruit.length || spiceOrVegetable || facts.polish || facts.caramelizedHoney ? "M4F" : "M4A";
    }
    if (facts.polish) return has("vegetable") ? "M4F" : "M4C";
    if (has("hops")) return "M4F";
    // Fruit and spice may support a bochet in the background. Vegetables may not.
    if (facts.caramelizedHoney) return has("vegetable") || facts.prominentBochetAddition ? "M4F" : "M4B";
    if (fruit.length && spiceOrVegetable) return "M3C";
    if (has("vegetable")) return "M3B";
    if (has("spice")) return "M3A";
    if (fruit.length) return fruit.length > 1 ? "M2E" : fruitStyles[fruit[0]];
    return facts.sweetness && traditionalStyles[facts.sweetness];
}

/**
 * The style once noticeable wood or prior barrel contents are counted. M4D and
 * M4E need an established base style, so an experimental mead stays M4F.
 */
export function applyBjcpAging(
    base: BjcpStyleCode,
    noticeable: { wood: boolean; priorContents: boolean },
): BjcpStyleCode {
    if (base === "M4F") return base;
    if (noticeable.wood) return noticeable.priorContents ? "M4E" : "M4D";
    return noticeable.priorContents ? "M4F" : base;
}

const distilledSpirit =
    /spirit|liquor|brandy|vodka|bourbon|whisk(e)?y|\brum\b|\bgin\b|cognac|armagnac|grappa|okowita|spirytus/i;

/**
 * M4C allows fortification with distilled spirits, so one does not make a
 * Polish mead experimental. Liqueurs are flavored and sweetened, and still do.
 */
export const isDistilledSpirit = (name: string) => distilledSpirit.test(name) && !/liqueur/i.test(name);

/** M4C's four varieties: water per part of honey, months of maturation, and % ABV. */
export const bjcpPolishVarieties = {
    czworniak: { name: "Czwórniak", water: 3, age: 9, min: 9, max: 12 },
    trojniak: { name: "Trójniak", water: 2, age: 12, min: 12, max: 15 },
    dwojniak: { name: "Dwójniak", water: 1, age: 24, min: 15, max: 18 },
    poltorak: { name: "Półtorak", water: 0.5, age: 36, min: 15, max: 18 },
} as const;
