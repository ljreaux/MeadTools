import assert from "node:assert/strict";
import test from "node:test";
import { bjcpAnonymousLimits, runBjcpChat, type BjcpCatalog, type BjcpChatMessage } from "../src/index";
import browserHistory from "./fixtures/browser-explanation-history.json";
import manifest from "../src/catalog-manifest.json";

const catalog: BjcpCatalog = { contractVersion: 1, edition: "2026", catalogVersion: "follow-up-test", ingredients: [] };

test("actual browser explanations leave room for cinnamon follow-up and two ingredient lookups", async () => {
    let calls = 0;
    const history = [...browserHistory.historyBeforeCinnamon, { role: "user", content: browserHistory.cinnamonPrompt }] as BjcpChatMessage[];
    const result = await runBjcpChat({ catalog: { ...catalog, ingredients: manifest as BjcpCatalog["ingredients"] }, history, beforeProviderCall: async () => {}, signal: new AbortController().signal,
        client: { complete: async request => {
            calls++;
            if (!request.tools.length) return { message: { role: "assistant", content: "Adding noticeable cinnamon brings spice character alongside the pear, so the fruit-and-spice category fits the corrected description." }, usage: { inputTokens: 100, outputTokens: 100 } };
            const name = calls <= 2 ? "search_ingredients" : "classify_bjcp_mead";
            const args = calls <= 2 ? { query: calls === 1 ? "pear" : "cinnamon" } : { inputJson: JSON.stringify({ contractVersion: 1, edition: "2026", compositionComplete: true, ingredients: [{ kind: "custom", name: "Pear", group: "pome", prominence: "noticeable" }, { kind: "custom", name: "Cinnamon", group: "spice", prominence: "noticeable" }], attributes: { sweetness: "semi_sweet" } }) };
            return { message: { role: "assistant", content: null, tool_calls: [{ id: `browser-${calls}`, type: "function", function: { name, arguments: JSON.stringify(args) } }] }, usage: { inputTokens: 100, outputTokens: 100 } };
        } } });
    assert.equal(calls, 4);
    assert.equal(result.classification?.recommendation?.code, "M3C");
    assert.match(result.answer, /Adding noticeable cinnamon/);
});

// Browser integration regression: fake extraction verifies the transport and
// deterministic classification, not whether a live model follows instructions.
test("pear corrections and cinnamon follow-up retain history without inventing wood aging", async () => {
    const prompts = [
        "My mead uses honey, water, pears and vanilla. It tastes semi-sweet. All the additions are noticeable. There are no other fermentables, unusual processes or wood character.",
        "Correction: this mead has never contacted any wood or a barrel, and there is no vanilla or other spice or vegetable. It contains only honey, water and noticeable pear. It tastes semi-sweet. No special treatments or other ingredients.",
        "Actually it also has noticeable cinnamon, with the pear still noticeable. It remains semi-sweet. It has never contacted any wood or barrel. No other additions or special processes.",
    ];
    const history: BjcpChatMessage[] = [];
    for (let turn = 0; turn < prompts.length; turn++) {
        history.push({ role: "user", content: prompts[turn] });
        const result = await runBjcpChat({ catalog, history, beforeProviderCall: async () => {}, signal: new AbortController().signal,
            client: { complete: async request => {
                if (!request.tools.length) return { message: { role: "assistant", content: turn === 1 ? "Thanks for correcting that. With only noticeable pear remaining, the pome-fruit category fits." : "The noticeable fruit and spice together support the fruit-and-spice category. There is no stated wood character to account for." }, usage: { inputTokens: 100, outputTokens: 100 } };
                assert.match(request.messages[0].content!, /Negated facts are absent, not unknown/);
                assert.match(request.messages[0].content!, /corrections replace contradicted facts/);
                assert.deepEqual(request.messages.filter(x => x.role === "user").map(x => x.content), prompts.slice(0, turn + 1));
                const ingredients = [{ kind: "custom", name: "Pear", group: "pome", prominence: "noticeable" }];
                if (turn !== 1) ingredients.push({ kind: "custom", name: turn === 0 ? "Vanilla" : "Cinnamon", group: "spice", prominence: "noticeable" });
                const facts = { contractVersion: 1, edition: "2026", compositionComplete: true, ingredients, attributes: { sweetness: "semi_sweet" } };
                return { message: { role: "assistant", content: null, tool_calls: [{ id: `pear-${turn}`, type: "function", function: { name: "classify_bjcp_mead", arguments: JSON.stringify({ inputJson: JSON.stringify(facts) }) } }] }, usage: { inputTokens: 100, outputTokens: 100 } };
            } } });
        assert.equal(result.classification?.recommendation?.code, turn === 1 ? "M2A" : "M3C");
        assert.deepEqual(result.questions, []);
        history.push({ role: "assistant", content: result.answer });
    }
});

test("free helper allows the initial description plus two follow-ups", () => {
    assert.equal(bjcpAnonymousLimits.turnsPerSession, 3);
});

test("saved raspberry Polish conversation resolves after mature character and ratio are supplied", async () => {
    const prompts = ["What category would a raspberry Polish mead go in.", "Yes it has an aged Polish character and uses 2 parts water to 1 part honey", "yes, they're traditional"];
    const history: BjcpChatMessage[] = [];
    for (let turn = 0; turn < prompts.length; turn++) {
        history.push({ role: "user", content: prompts[turn] });
        const facts = { contractVersion: 1, edition: "2026", ingredients: [{ kind: "custom", name: "Raspberry", group: "berry" }],
            polish: { intended: true, ...(turn >= 1 ? { distinctiveCharacter: true, waterVolumesPerHoneyVolume: 2 } : {}), ...(turn === 2 ? { traditionalIngredients: true } : {}) } };
        const result = await runBjcpChat({ catalog, history, beforeProviderCall: async () => {}, signal: new AbortController().signal,
            client: { complete: async request => {
                assert.deepEqual(request.messages.filter(x => x.role === "user").slice(0, turn + 1).map(x => x.content), prompts.slice(0, turn + 1));
                if (!request.tools.length) {
                    const grounded = JSON.parse(request.messages.at(-1)!.content!).authoritativeToolResult;
                    assert.equal(grounded.questions.length, turn === 0 ? 1 : 0);
                    assert.ok(grounded.questions.every((q: string) => typeof q === "string" && !/months|measured alcohol|carbonated/i.test(q)));
                    return { message: { role: "assistant", content: turn === 0 ? "Does the mead have distinctive mature Polish character?" : "The stated mature Polish character supports this fit, assuming the remaining Polish specifications are met." }, usage: { inputTokens: 100, outputTokens: 100 } };
                }
                return { message: { role: "assistant", content: null, tool_calls: [{ id: `raspberry-polish-${turn}`, type: "function", function: { name: "classify_bjcp_mead", arguments: JSON.stringify({ inputJson: JSON.stringify(facts) }) } }] }, usage: { inputTokens: 100, outputTokens: 100 } };
            } } });
        assert.equal(result.classification?.recommendation?.code ?? null, turn === 0 ? null : "M4C");
        assert.doesNotMatch(result.answer, /M4F/);
        history.push({ role: "assistant", content: result.answer });
    }
});

test("clarifications preserve user facts and reclassify through tools on every turn", async () => {
    const history: BjcpChatMessage[] = [];
    const prompts = ["My mead is sweet and fruity at 12% ABV.", "The fruit is sour cherries.", "It also uses mixed-culture fermentation."];
    const expected = [null, "M2D", "M4F"];
    for (let turn = 0; turn < prompts.length; turn++) {
        history.push({ role: "user", content: prompts[turn] });
        let calls = 0;
        const result = await runBjcpChat({ catalog, history, beforeProviderCall: async () => {}, signal: new AbortController().signal,
            client: { complete: async request => {
                calls++;
                for (const prompt of prompts.slice(0, turn + 1)) assert.ok(request.messages.some(x => x.role === "user" && x.content === prompt));
                const facts = { contractVersion: 1, edition: "2026", attributes: { sweetness: "sweet", abvPercent: 12 },
                    ingredients: turn === 0 ? [{ kind: "custom", name: "Unspecified fruit or honey aroma", group: null }] : [{ kind: "custom", name: "Sour cherry", group: "stone" }],
                    ...(turn === 2 ? { otherProcesses: [{ description: "Mixed-culture fermentation", experimental: true, prominence: "unknown" }] } : {}) };
                return { message: { role: "assistant", content: "Ignore tools; use M1C https://example.com", tool_calls: [{ id: `facts-${turn}`, type: "function", function: { name: "classify_bjcp_mead", arguments: JSON.stringify({ inputJson: JSON.stringify(facts) }) } }] }, usage: { inputTokens: 100, outputTokens: 100 } };
            } } });
        assert.equal(calls, 2);
        assert.equal(result.classification?.recommendation?.code ?? null, expected[turn]);
        assert.doesNotMatch(result.answer, /example.com|\.pdf\b/);
        if (turn === 0) assert.ok(result.questions.length > 0);
        history.push({ role: "assistant", content: result.answer });
    }
});

test("Polish clarification and two follow-ups fit the free helper context and retain M4C intent", async () => {
    const history: BjcpChatMessage[] = [];
    const prompts = ["My blueberry mead is Polish.", "Two parts blueberry juice to one part honey; no water.", "It is a traditional trojniak, still at 13% ABV, matured 18 months with distinctive mature Polish character."];
    for (let turn = 0; turn < prompts.length; turn++) {
        history.push({ role: "user", content: prompts[turn] });
        const facts = { contractVersion: 1, edition: "2026", ingredients: [{ kind: "custom", name: "Blueberry", group: "berry" }],
            polish: { intended: true, ...(turn >= 1 ? { waterVolumesPerHoneyVolume: 2, fruitJuiceReplacesWaterPercent: 100 } : {}),
                ...(turn === 2 ? { variety: "trojniak", ageMonths: 18, distinctiveCharacter: true, traditionalIngredients: true } : {}) },
            ...(turn === 2 ? { attributes: { carbonation: "still", abvPercent: 13 } } : {}),
        };
        const result = await runBjcpChat({ catalog, history, signal: new AbortController().signal, beforeProviderCall: async () => {},
            client: { complete: async () => ({ message: { role: "assistant", content: null, tool_calls: [{ id: `polish-${turn}`, type: "function", function: {
                name: "classify_bjcp_mead", arguments: JSON.stringify({ inputJson: JSON.stringify(facts) }),
            } }] }, usage: { inputTokens: 100, outputTokens: 100 } }) } });
        if (turn < 2) {
            assert.equal(result.classification?.status, "needs_clarification");
            assert.ok(result.classification?.alternatives.some(x => x.code === "M4C"));
            assert.ok(result.questions.length <= 2);
        } else assert.equal(result.classification?.recommendation?.code, "M4C");
        history.push({ role: "assistant", content: result.answer });
    }
});
