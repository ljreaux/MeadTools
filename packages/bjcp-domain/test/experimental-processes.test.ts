import assert from "node:assert/strict";
import test from "node:test";
import { classifyBjcpMead, runBjcpChat, type BjcpCatalog } from "../src/index";

const catalog: BjcpCatalog = { contractVersion: 1, edition: "2026", catalogVersion: "process-regression", ingredients: [] };
const request = (description: string, experimental: boolean | null = null, prominence = "unknown") => ({ contractVersion: 1, edition: "2026", ingredients: [], otherProcesses: [{ description, experimental, prominence }] });

test("described smoking and mixed fermentation get a qualified M4F best fit without invented sensory facts", () => {
    for (const description of ["Mixed fermentation culture", "Mixed-culture fermentation", "Smoked honey", "Smoking/smoked honey character or process"]) {
        const input = request(description);
        const result = classifyBjcpMead(input, catalog);
        assert.equal(result.recommendation?.code, "M4F", description);
        assert.equal(result.questions.length, 0);
        assert.ok(result.caveats.some(x => /identifiable|perceptible/.test(x)));
        assert.ok(result.missingDeclarations.some(x => x.path === "attributes.sweetness"));
        assert.equal(input.otherProcesses[0].prominence, "unknown");
    }
});

test("explicitly absent or nonexperimental process character still permits an ordinary base style", () => {
    for (const patch of [{ experimental: false }, { prominence: "none" }]) {
        const input = request("Smoked honey", true);
        Object.assign(input.otherProcesses[0], patch);
        assert.equal(classifyBjcpMead({ ...input, attributes: { sweetness: "dry" } }, catalog).recommendation?.code, "M1A");
    }
    assert.equal(classifyBjcpMead({ ...request("No added water", false), attributes: { sweetness: "dry" } }, catalog).recommendation?.code, "M1A");
    assert.equal(classifyBjcpMead(request("Smoky honey aroma"), catalog).recommendation, null);
});

test("case 45 and 46 anonymous responses recommend M4F rather than requesting sweetness first", async () => {
    for (const description of ["Mixed fermentation culture", "Smoked honey"]) {
        const result = await runBjcpChat({ catalog, history: [{ role: "user", content: `My mead uses ${description}.` }], beforeProviderCall: async () => {}, signal: new AbortController().signal,
            client: { complete: async () => ({ message: { role: "assistant", content: null, tool_calls: [{ id: "process", type: "function", function: { name: "classify_bjcp_mead", arguments: JSON.stringify({ inputJson: JSON.stringify(request(description)) }) } }] }, usage: { inputTokens: 100, outputTokens: 100 } }) } });
        assert.match(result.answer, /Best fit: \[M4F Experimental Mead\]/);
        assert.equal(result.questions.length, 0);
    }
});
