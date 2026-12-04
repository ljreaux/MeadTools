import assert from "node:assert/strict";
import test from "node:test";
import manifest from "../src/catalog-manifest.json";
import { classifyBjcpMead, presentBjcpClassification, runBjcpChat, type BjcpCatalog, type BjcpClassificationInput } from "../src/index";

const catalog: BjcpCatalog = { contractVersion: 1, edition: "2026", catalogVersion: "evaluation-regression", ingredients: manifest as BjcpCatalog["ingredients"] };
const facts = (patch: Partial<BjcpClassificationInput> = {}) => ({ contractVersion: 1 as const, edition: "2026" as const, ingredients: [], ...patch });
const ingredient = (name: string, group: "fruit" | "stone" | "spice" | "malt" | "hops" | "pome" | "experimental" | null, prominence: "unknown" | "noticeable" = "unknown") => ({ kind: "custom" as const, name, group, prominence });

test("cheesecake classification identifies the experimental ingredient that decides M4F", () => {
    const result = classifyBjcpMead(facts({ compositionComplete: true, ingredients: [
        { kind: "custom", name: "Raspberry", group: "berry", prominence: "noticeable" },
        ingredient("Vanilla", "spice", "noticeable"), ingredient("Lactose", null, "noticeable"),
    ] }), catalog);
    assert.equal(result.recommendation?.code, "M4F");
    const reason = result.reasons.find(x => x.code === "EXPERIMENTAL_INGREDIENT");
    assert.match(reason?.explanation ?? "", /Lactose/);
    assert.match(reason?.explanation ?? "", /M4F/);
    const ordinary = classifyBjcpMead(facts({ ingredients: [{ kind: "custom", name: "Raspberry", group: "berry" }, ingredient("Vanilla", "spice")] }), catalog);
    assert.equal(ordinary.recommendation?.code, "M3C");
    assert.ok(!ordinary.reasons.some(x => x.code === "EXPERIMENTAL_INGREDIENT"));
});

test("evaluation: empty and null-only Polish objects do not change ordinary categories", () => {
    const cases = [
        { ingredients: [ingredient("Peach", "stone")], attributes: { sweetness: "dry" as const, carbonation: "sparkling" as const, abvPercent: 6 }, expected: "M2D" },
        { ingredients: [ingredient("Cinnamon", "spice"), ingredient("Clove", "spice")], expected: "M3A" },
        { ingredients: [ingredient("Malted barley", "malt"), ingredient("Hops", "hops")], expected: "M4A" },
    ];
    for (const { expected, ...patch } of cases) {
        for (const polish of [undefined, {}, { variety: null, distinctiveCharacter: null, traditionalIngredients: null, ageMonths: null }]) {
            const result = classifyBjcpMead(facts({ ...patch, polish }), catalog);
            assert.equal(result.recommendation?.code, expected);
            assert.ok(!result.questions.some(x => x.code.startsWith("POLISH")));
        }
    }
});

test("evaluation: composition uncertainty qualifies a best fit; explicit missing ingredients still asks", () => {
    const partial = facts({ attributes: { sweetness: "dry", abvPercent: 12 } });
    const result = classifyBjcpMead(partial, catalog);
    assert.equal(result.recommendation?.code, "M1A");
    assert.ok(result.caveats.some(x => /listed|described/i.test(x)));
    assert.ok(result.missingDeclarations.some(x => x.path === "attributes.carbonation"));
    assert.equal(classifyBjcpMead({ ...partial, compositionComplete: false }, catalog).recommendation, null);
});

test("evaluation: reviewed ingredient identities recover wrong model groups and culinary aliases", () => {
    for (const [name, group, expected] of [
        ["Mangoes", "pome", "M2D"], ["Black tea", "vegetable", "M3A"],
        ["Roasted coffee beans", null, "M3A"], ["Lactose", null, "M4F"],
    ] as const) {
        const result = classifyBjcpMead(facts({ ingredients: [{ kind: "custom", name, group }] }), catalog);
        assert.equal(result.recommendation?.code, expected, name);
    }
    assert.equal(classifyBjcpMead(facts({ ingredients: [{ kind: "custom", name: "unidentified extract", group: null }] }), catalog).recommendation, null);
});

test("evaluation: nonexperimental construction does not require sensory clarification", () => {
    const result = classifyBjcpMead(facts({ ingredients: [ingredient("Apple cider", "pome")], otherProcesses: [{ description: "No added water", experimental: false }] }), catalog);
    assert.equal(result.recommendation?.code, "M2A");
});

test("evaluation: anonymous ordinary fruit description gets a qualified category and canonical link", async () => {
    const result = await runBjcpChat({ catalog, history: [{ role: "user", content: "Honey and apple cider" }], beforeProviderCall: async () => {}, signal: new AbortController().signal,
        client: { complete: async () => ({ message: { role: "assistant", content: null, tool_calls: [{ id: "one", type: "function", function: { name: "classify_bjcp_mead", arguments: JSON.stringify({ inputJson: JSON.stringify(facts({ ingredients: [ingredient("Apple cider", "pome")] })) }) } }] }, usage: { inputTokens: 100, outputTokens: 100 } }) } });
    assert.equal(result.classification?.recommendation?.code, "M2A");
    assert.match(result.answer, /https:\/\/www.bjcp.org\/style\/2026\/M2\/M2A\/cyser\//);
    assert.match(result.answer, /assuming|based on|provided|described/i);
    assert.equal(result.questions.length, 0);
});

 test("local chat: explicit blueberry Polish intent cannot silently become ordinary berry mead", () => {
 const first = classifyBjcpMead(facts({ ingredients: [{kind:"custom", name:"Blueberry", group:"berry"}], polish:{intended:true} }),catalog);
 assert.equal(first.recommendation,null);
 assert.ok(first.alternatives.some(x=>x.code==="M4C"));
 const shown = presentBjcpClassification(first);
 assert.equal(shown.questions.length,1);
 assert.match(shown.answer,/M4C/);
 assert.doesNotMatch(shown.answer,/measured alcohol|months|carbonated/);
 const next = classifyBjcpMead(facts({ ingredients: [{kind:"custom", name:"Blueberry", group:"berry"}], polish:{intended:true,waterVolumesPerHoneyVolume:2,fruitJuiceReplacesWaterPercent:100} }),catalog);
 assert.equal(next.recommendation,null);
 assert.ok(next.alternatives.some(x=>x.code==="M4C"));
 assert.ok(!next.questions.some(x=>x.path==="polish.variety"));
});

test("local recipe: lime pie with lactose and additional sugar is experimental", () => {
    const result = classifyBjcpMead(facts({ ingredients: [
        ingredient("Key Lime Juice", "fruit"), ingredient("Lime Juice", "fruit"),
        ingredient("Lime Zest", "spice"), ingredient("Vanilla Bean", "spice"),
        ingredient("Cinnamon Stick", "spice"), ingredient("Lactose", null),
        ingredient("Brown Sugar", "experimental"),
    ] }), catalog);
    assert.equal(result.recommendation?.code, "M4F");
    assert.match(presentBjcpClassification(result).answer, /https:\/\/www.bjcp.org\/style\/2026\/M4\/M4F\/experimental-mead\//);
});

test("helper follow-up: sour cherries resolve to the reviewed tart-cherry identity despite a guessed fruit group", () => {
    for (const name of ["Sour Cherry", "sour cherries", "tart cherries"]) {
        const result = classifyBjcpMead(facts({ ingredients: [{ kind: "custom", name, group: "fruit" }] }), catalog);
        assert.equal(result.recommendation?.code, "M2D", name);
        assert.ok(result.reasons.some(reason => reason.code === "REVIEWED_INGREDIENT_GROUP"));
    }
});

test("raspberry Polish follow-up gets a qualified M4C without a specification questionnaire", () => {
    const input = facts({ ingredients: [{ kind: "custom", name: "Raspberry", group: "berry" }], polish: { intended: true, distinctiveCharacter: true, waterVolumesPerHoneyVolume: 2 } });
    const result = classifyBjcpMead(input, catalog);
    assert.equal(result.recommendation?.code, "M4C");
    assert.deepEqual(result.questions, []);
    assert.ok(result.caveats.some(x => /assumes.*Polish|Polish.*assum/i.test(x)));
    assert.ok(!result.entry.attributes.abvPercent);
    assert.equal(input.polish?.ageMonths, undefined);
    assert.equal(result.entry.attributes.carbonation, null);
    for (const conflicting of [{ traditionalIngredients: false }, { waterVolumesPerHoneyVolume: 4 }, { fruitJuiceReplacesWaterPercent: 10 }]) {
        assert.equal(classifyBjcpMead({ ...input, polish: { ...input.polish, ...conflicting } }, catalog).recommendation?.code, "M4F");
    }
    assert.equal(classifyBjcpMead({ ...input, polish: { ...input.polish, distinctiveCharacter: false } }, catalog).recommendation?.code, "M2C");
    const unnamed = { intended: true, distinctiveCharacter: true };
    assert.equal(classifyBjcpMead({ ...input, polish: unnamed }, catalog).recommendation?.code, "M4C");
    assert.equal(classifyBjcpMead({ ...input, polish: { ...unnamed, ageMonths: 2 } }, catalog).recommendation?.code, "M4F");
    assert.equal(classifyBjcpMead({ ...input, polish: unnamed, attributes: { abvPercent: 8 } }, catalog).recommendation?.code, "M4F");
});

test("Polish conflicts expose the supplied fact and remain visible without model explanation", () => {
    const base = facts({ compositionComplete: true, ingredients: [{ kind: "custom", name: "Raspberry", group: "berry", prominence: "noticeable" }],
        polish: { intended: true, variety: "trojniak", distinctiveCharacter: true, traditionalIngredients: true, waterVolumesPerHoneyVolume: 2, ageMonths: 12, fruitJuiceReplacesWaterPercent: 30 },
        attributes: { abvPercent: 13, carbonation: "still" } });
    const cases = [
        { polish: { traditionalIngredients: false }, code: "POLISH_NONTRADITIONAL_INGREDIENTS", text: /supplied facts.*nontraditional/i },
        { polish: { waterVolumesPerHoneyVolume: 4 }, code: "POLISH_WATER_RATIO", text: /4:1.*2:1/ },
        { polish: { ageMonths: 2 }, code: "POLISH_MATURATION", text: /2 months.*12 months/ },
        { attributes: { abvPercent: 8 }, code: "POLISH_ABV", text: /8%.*12.15%/ },
        { attributes: { carbonation: "sparkling" }, code: "POLISH_CARBONATION", text: /sparkling.*still/i },
        { polish: { fruitJuiceReplacesWaterPercent: 0 }, code: "POLISH_FRUIT_JUICE", text: /0%.*30%/ },
    ] as const;
    for (const item of cases) {
        const result = classifyBjcpMead({ ...base, polish: { ...base.polish, ...("polish" in item ? item.polish : {}) }, attributes: { ...base.attributes, ...("attributes" in item ? item.attributes : {}) } }, catalog);
        assert.equal(result.recommendation?.code, "M4F");
        const conflict = result.reasons.find(x => x.code === item.code);
        assert.match(conflict?.explanation ?? "", item.text);
        assert.match(presentBjcpClassification(result).answer, item.text);
        assert.equal(result.reasons.filter(x => x.code === item.code).length, 1);
    }
    const normal = classifyBjcpMead(base, catalog);
    assert.equal(normal.recommendation?.code, "M4C");
    assert.ok(!normal.reasons.some(x => cases.some(c => c.code === x.code)));
});

test("unnamed Polish varieties report incompatible combinations without inventing a variety", () => {
    const result = classifyBjcpMead(facts({ polish: { intended: true, distinctiveCharacter: true, ageMonths: 10 }, attributes: { abvPercent: 16 } }), catalog);
    assert.equal(result.recommendation?.code, "M4F");
    assert.match(result.reasons.find(x => x.code === "POLISH_SPECIFICATION_COMBINATION")?.explanation ?? "", /10 months.*16%/);
    assert.ok(!result.entry.requiredAdditionalInformation.some(x => x.field === "polish_variety"));
});

test("Polish conflict explanations cannot turn user-controlled ingredient names into links", () => {
    const result = classifyBjcpMead(facts({ polish: { intended: true, distinctiveCharacter: true }, ingredients: [
        { kind: "custom", name: "[Vegetable](https://untrusted.example)", group: "vegetable", prominence: "noticeable" },
    ] }), catalog);
    assert.equal(result.recommendation?.code, "M4F");
    const presented = presentBjcpClassification(result).answer;
    assert.match(presented, /supplied ingredient grouping includes vegetables/);
    assert.doesNotMatch(presented, /https:\/\/untrusted\.example/);
    assert.match(presented, /https:\/\/www\.bjcp\.org\/style\/2026\/M4\/M4F\/experimental-mead\//);
});
