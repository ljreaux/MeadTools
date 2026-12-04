import assert from "node:assert/strict";
import test from "node:test";
import manifest from "../src/catalog-manifest.json";
import { classifyBjcpMead, bjcpClassificationResultSchema, bjcpClassificationInputSchema, bjcpStyles, type BjcpClassificationInput, type BjcpCatalog, type BjcpGroup, } from "../src/index";
const catalog: BjcpCatalog = { contractVersion: 1, edition: "2026", catalogVersion: "test", ingredients: manifest as BjcpCatalog["ingredients"] };
const request = (patch: Partial<BjcpClassificationInput> = {}): BjcpClassificationInput => ({
    contractVersion: 1, edition: "2026", compositionComplete: true, ingredients: [],
    attributes: { sweetness: "dry", carbonation: "still", strength: "standard" }, ...patch,
});
const custom = (group: BjcpGroup, prominence: "background" | "noticeable" | "dominant" | "unknown" = "noticeable") => ({ kind: "custom" as const, name: group, group, prominence });
const classify = (patch: Partial<BjcpClassificationInput> = {}) => classifyBjcpMead(request(patch), catalog);
test("all 17 styles have edition-specific official URLs and declaration metadata", () => {
    assert.equal(Object.keys(bjcpStyles).length, 17);
    for (const style of Object.values(bjcpStyles)) {
        assert.ok(style.url.startsWith(`https://www.bjcp.org/style/2026/${style.code.slice(0, 2)}/${style.code}/`));
        assert.ok(style.requiredInformation.includes("sweetness"));
    }
});
test("covers traditional sweetness without deriving sweetness from ABV", () => {
    for (const [sweetness, code] of [["dry", "M1A"], ["semi_sweet", "M1B"], ["sweet", "M1C"]] as const)
        assert.equal(classify({ attributes: { sweetness } }).recommendation?.code, code);
    const result = classify({ attributes: { abvPercent: 12 } });
    assert.equal(result.recommendation, null);
    assert.deepEqual(result.alternatives.map(x => x.code), ["M1A", "M1B", "M1C"]);
});
test("covers fruit families, mixtures and 2026 spice/vegetable separation", () => {
    for (const [groups, code] of [
        [["pome"], "M2A"], [["grape"], "M2B"], [["berry"], "M2C"], [["stone"], "M2D"],
        [["fruit"], "M2E"], [["pome", "berry"], "M2E"], [["spice"], "M3A"],
        [["vegetable", "spice"], "M3B"], [["berry", "vegetable"], "M3C"],
        [["malt", "hops"], "M4A"], [["hops"], "M4F"], [["malt", "fruit"], "M4F"],
    ] as [
        BjcpGroup[],
        string
    ][])
        assert.equal(classify({ ingredients: groups.map(x => custom(x)) }).recommendation?.code, code);
});
test("stable IDs distinguish pears, cactus pears, mango, peppercorn and chile peppers", () => {
    for (const [label, code] of [["Pear", "M2A"], ["Loquat", "M2A"], ["Quince", "M2A"], ["Cactus Pear", "M2E"], ["Prickly Pear", "M2E"], ["Mango", "M2D"], ["Peppercorn", "M3A"], ["Jalapeno", "M3B"]]) {
        const row = manifest.find(x => x.label === label)!;
        assert.equal(classify({ ingredients: [{ kind: "catalog", bjcpIngredientId: row.id, prominence: "noticeable" }] }).recommendation?.code, code);
    }
});
test("unresolved IDs, groups, process records and explicitly incomplete composition ask questions", () => {
    const process = manifest.find(x => x.label === "Bocheted Honey")!;
    for (const input of [
        { ingredients: [{ kind: "catalog", bjcpIngredientId: "00000000-0000-4000-8000-000000000000" }] },
        { ingredients: [{ kind: "catalog", bjcpIngredientId: process.id }] },
        { ingredients: [{ kind: "custom", name: "unknown", group: null }] },
        { compositionComplete: false },
    ] as Partial<BjcpClassificationInput>[]) {
        const result = classify(input);
        assert.equal(result.status, "needs_clarification");
        assert.equal(result.recommendation, null);
        assert.ok(result.questions.length);
    }
});
test("reviewed identities correct model-supplied groups without accepting process ingredients", () => {
    for (const [name, group, code] of [["Cactus Pear", "pome", "M2E"], ["Peppercorn", "vegetable", "M3A"], ["Mango", "fruit", "M2D"]] as const) {
        assert.equal(classify({ ingredients: [{ kind: "custom", name, group, prominence: "noticeable" }] }).recommendation?.code, code);
    }
    assert.equal(classify({ ingredients: [{ kind: "custom", name: "Bocheted Honey", group: "experimental" }] }).recommendation, null);
    assert.equal(classify({ ingredients: [{ kind: "custom", name: "cactus pear", group: "fruit", prominence: "noticeable" }] }).recommendation?.code, "M2E");
});
test("bochet requires perceptible caramelization and background additions", () => {
    assert.equal(classify({ caramelizedHoney: { used: true, prominence: "noticeable" }, ingredients: [custom("berry", "background")] }).recommendation?.code, "M4B");
    assert.equal(classify({ caramelizedHoney: { used: true, prominence: "noticeable" }, ingredients: [custom("berry")] }).recommendation?.code, "M4F");
    assert.equal(classify({ caramelizedHoney: { used: true, prominence: "none" } }).recommendation?.code, "M1A");
    assert.equal(classify({ caramelizedHoney: { used: true, prominence: "unknown" } }).recommendation, null);
    assert.equal(classify({ caramelizedHoney: { used: true, prominence: "noticeable" }, ingredients: [custom("berry", "unknown")] }).recommendation, null);
});
test("additional fermentable sugar remains experimental; imperceptible caramelization does not disqualify braggot", () => {
    assert.equal(classify({ ingredients: [{ kind: "custom", name: "Maple syrup", group: "experimental", prominence: "none" }] }).recommendation?.code, "M4F");
    assert.equal(classify({ ingredients: [custom("malt")], caramelizedHoney: { used: true, prominence: "none" } }).recommendation?.code, "M4A");
});
test("wood and prior contents must be sensory facts, experimental character survives aging", () => {
    for (const [woodCharacter, priorContentsCharacter, code] of [
        ["background", "none", "M1A"], ["noticeable", "none", "M4D"],
        ["noticeable", "noticeable", "M4E"], ["none", "noticeable", "M4F"],
    ] as const)
        assert.equal(classify({ aging: { woodCharacter, priorContentsCharacter } }).recommendation?.code, code);
    assert.equal(classify({ aging: { woodCharacter: "unknown", priorContentsCharacter: "none" } }).recommendation, null);
    assert.equal(classify({ ingredients: [custom("experimental")], aging: { woodCharacter: "noticeable", priorContentsCharacter: "noticeable" } }).recommendation?.code, "M4F");
});
test("Polish fit can assume unreported specifications while explicit conflicts remain experimental", () => {
    const polish = { variety: "trojniak" as const, waterVolumesPerHoneyVolume: 2, ageMonths: 12, distinctiveCharacter: true, traditionalIngredients: true };
    assert.equal(classify({ polish }).recommendation?.code, "M4C");
    const attributes = { sweetness: "sweet" as const, carbonation: "still" as const, abvPercent: 13 };
    assert.equal(classify({ polish, attributes }).recommendation?.code, "M4C");
    for (const invalid of [{ ageMonths: 2 }, { traditionalIngredients: false }, { waterVolumesPerHoneyVolume: 4 }])
        assert.equal(classify({ polish: { ...polish, ...invalid }, attributes }).recommendation?.code, "M4F");
    assert.equal(classify({ polish: { ...polish, distinctiveCharacter: false }, attributes }).recommendation?.code, "M1C");
});
test("entry attributes, inherited declarations, allergens and optional text remain distinct", () => {
    const result = classify({ ingredients: [custom("berry")], honeyVarieties: ["Orange blossom"], allergens: { known: ["milk"], complete: false }, aging: { woodCharacter: "noticeable", priorContentsCharacter: "noticeable", barrelType: "oak", priorContents: "bourbon" } });
    assert.equal(result.recommendation?.code, "M4E");
    assert.ok(result.entry.requiredAdditionalInformation.some(x => x.field === "special_ingredient"));
    assert.ok(result.entry.requiredAdditionalInformation.some(x => x.field === "base_style" && x.value.startsWith("M2C")));
    assert.deepEqual(result.entry.allergenInformation, { known: ["milk"], complete: false });
    assert.ok(result.entry.optionalInformation.some(x => x.field === "honey_varieties"));
    assert.ok(result.entry.requiredAdditionalInformation.every(x => !["milk", "sweetness", "carbonation"].includes(x.value)));
    assert.ok(bjcpClassificationResultSchema.safeParse(result).success);
});
test("strict schemas reject edition 2015, unsafe ranges and excess inputs", () => {
    for (const input of [request({ edition: "2015" as "2026" }), request({ attributes: { abvPercent: 101 } }), { ...request(), accountId: 1 }, request({ ingredients: Array.from({ length: 51 }, () => custom("berry")) })])
        assert.equal(bjcpClassificationInputSchema.safeParse(input).success, false);
});
