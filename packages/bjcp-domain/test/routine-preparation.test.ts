import assert from "node:assert/strict";
import test from "node:test";
import { classifyBjcpMead, presentBjcpClassification, runBjcpChat, type BjcpCatalog } from "../src/index";

const catalog: BjcpCatalog = { contractVersion: 1, edition: "2026", catalogVersion: "routine-preparation-regression", ingredients: [] };
const ingredients = [
    { kind: "custom" as const, name: "Raspberry", group: "berry" as const },
    { kind: "custom" as const, name: "Lactose", group: null },
    { kind: "custom" as const, name: "Vanilla", group: "spice" as const },
];
const facts = { contractVersion: 1, edition: "2026", compositionComplete: true, ingredients };

test("dessert ingredients classify without needing entry declarations or routine preparation as processes", () => {
    const result = classifyBjcpMead(facts, catalog);
    assert.equal(result.recommendation?.code, "M4F");
    assert.equal(result.status, "classified");
    assert.equal(result.questions.length, 0);
    assert.ok(result.missingDeclarations.some(q => q.path === "attributes.sweetness"));
    assert.ok(result.missingDeclarations.some(q => q.path === "attributes.carbonation"));
    assert.ok(result.missingDeclarations.some(q => q.path === "attributes.strength"));
    assert.ok(result.missingDeclarations.some(q => q.path === "experimentalDescription"));
    const shown = presentBjcpClassification(result);
    assert.match(shown.answer, /Best fit: \[M4F Experimental Mead\]/);
    assert.equal(shown.questions.length, 0);
});

test("free helper publishes a category from parsed ingredients despite prose requesting unnecessary declarations", async () => {
    const result = await runBjcpChat({ catalog,
        history: [{ role: "user", content: "Raspberry, lactose and vanilla mead. I made a syrup, stabilized, and backsweetened it in secondary." }],
        signal: new AbortController().signal, beforeProviderCall: async () => {},
        client: { complete: async () => ({
            message: { role: "assistant", content: "I cannot classify until sweetness and carbonation are declared.", tool_calls: [{ id: "ingredients", type: "function", function: {
                name: "classify_bjcp_mead", arguments: JSON.stringify({ inputJson: JSON.stringify(facts) }),
            } }] }, usage: { inputTokens: 100, outputTokens: 100 },
        }) },
    });
    assert.equal(result.classification?.recommendation?.code, "M4F");
    assert.match(result.answer, /Best fit:/);
    assert.doesNotMatch(result.answer, /cannot classify|until|stabiliz|syrup/i);
    assert.equal(result.questions.length, 0);
});

test("known noncatalog dessert additions can be submitted in existing groups without asking their culinary identity", () => {
    const result = classifyBjcpMead({ ...facts, ingredients: [
        ...ingredients,
        { kind: "custom", name: "Cream cheese powder", group: "experimental" },
        { kind: "custom", name: "Graham crackers", group: "experimental" },
    ] }, catalog);
    assert.equal(result.status, "classified");
    assert.equal(result.recommendation?.code, "M4F");
    assert.equal(result.questions.length, 0);
    assert.ok(result.missingDeclarations.length > 0);
});
