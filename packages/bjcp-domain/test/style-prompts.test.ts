import assert from "node:assert/strict";
import test from "node:test";
import fixtures from "./fixtures/style-prompts-2026.json";
import manifest from "../src/catalog-manifest.json";
import { bjcpStyles, classifyBjcpMead, runBjcpChat, searchBjcpIngredients, type BjcpCatalog } from "../src/index";

const catalog: BjcpCatalog = { contractVersion: 1, edition: "2026", catalogVersion: "regression", ingredients: manifest as BjcpCatalog["ingredients"] };

// These are reviewed, hand-authored structured facts for the evaluation's 50
// prompts. Fake completions exercise the real anonymous workflow without spend.
// Passing does NOT measure a live model's extraction or MCP client compliance.
test("all 50 evaluation descriptions have deterministic category/question and link coverage", async t => {
    assert.equal(fixtures.length, 50);
    for (const fixture of fixtures) await t.test(`#${fixture.id}: ${fixture.prompt}`, async () => {
        const result = classifyBjcpMead(fixture.facts, catalog);
        assert.equal(result.recommendation?.code ?? null, fixture.expectedCode);
        if (fixture.requiredQuestionCode) assert.ok(result.questions.some(x => x.code === fixture.requiredQuestionCode));
        assert.ok(result.questions.every(x => !x.code.startsWith("POLISH")));
        const chat = await runBjcpChat({ catalog, history: [{ role: "user", content: fixture.prompt }], beforeProviderCall: async () => {}, signal: new AbortController().signal,
            client: { complete: async () => ({ message: { role: "assistant", content: null, tool_calls: [{ id: "facts", type: "function", function: { name: "classify_bjcp_mead", arguments: JSON.stringify({ inputJson: JSON.stringify(fixture.facts) }) } }] }, usage: { inputTokens: 100, outputTokens: 100 } }) } });
        assert.deepEqual(chat.classification, result);
        if (result.recommendation) assert.ok(chat.answer.includes(result.recommendation.url));
        for (const url of chat.answer.match(/https:\/\/[^)\s]+/g) ?? []) assert.ok(Object.values(bjcpStyles).some(style => style.url === url));
    });
});

test("culinary lookup recovers coffee and plural mango but preserves juice/zest and chile/pepper distinctions", () => {
    for (const [query, name] of [["Roasted coffee beans", "Coffee"], ["mangoes", "Mango"], ["lime juice", "Lime"], ["lime zest", "Lime Zest"], ["peppercorn", "Peppercorn"], ["jalapeño", "Jalapeno"]]) {
        assert.equal(searchBjcpIngredients(query, catalog)[0]?.label, name);
    }
});
