import assert from "node:assert/strict";
import test from "node:test";
import { executeHostedAgentTool, executeMcpAgentTool, mcpAgentToolDefinitions, isMcpAccountReadTool } from "../src/index";
import type { BjcpCatalog } from "@meadtools/bjcp-domain";
const catalog: BjcpCatalog = { contractVersion: 1, edition: "2026", catalogVersion: "test", ingredients: [] };
test("MCP and authenticated hosted chat share the classifier and preserve consent boundaries", async () => {
    const input = { contractVersion: 1, edition: "2026", compositionComplete: true, ingredients: [], attributes: { sweetness: "sweet" } };
    const options = { bjcpCatalogLookup: async () => catalog };
    const expected = await executeHostedAgentTool("classify_bjcp_mead", input, options);
    assert.deepEqual(await executeMcpAgentTool("classify_bjcp_mead", input, options), expected);
    assert.equal(expected.status, "ok");
    assert.equal(isMcpAccountReadTool("classify_bjcp_mead"), false);
    assert.ok(mcpAgentToolDefinitions.some(x => x.name === "classify_bjcp_mead"));
});
test("empty ingredient search remains brewing data; edition-aware search uses distinct BJCP IDs", async () => {
    const options = { ingredientLookup: async () => [{ id: 1, name: "Pear", category: "fruit", brix: 10 }], bjcpCatalogLookup: async () => catalog };
    const brewing = await executeMcpAgentTool("search_ingredients", {}, options);
    assert.deepEqual(brewing, { status: "ok", result: [{ id: 1, name: "Pear", category: "fruit", brix: 10 }] });
    assert.deepEqual(await executeMcpAgentTool("search_ingredients", { edition: "2026", query: "pear" }, options), { status: "ok", result: { kind: "bjcp", edition: "2026", catalogVersion: "test", ingredients: [] } });
    assert.equal((await executeMcpAgentTool("search_ingredients", { edition: "2015" }, options)).status, "invalid_input");
});

test("classification tools return shared presentation and never infer sweetness from ABV", async () => {
    const options = { bjcpCatalogLookup: async () => catalog };
    for (const execute of [executeHostedAgentTool, executeMcpAgentTool]) {
        const result = await execute("classify_bjcp_mead", { contractVersion: 1, edition: "2026", ingredients: [], attributes: { abvPercent: 13 }, polish: {} }, options);
        assert.equal(result.status, "ok");
        assert.ok("answer" in result && typeof result.answer === "string");
        assert.match(result.answer as string, /taste dry, semi-sweet, or sweet/);
        assert.match(result.answer as string, /https:\/\/www.bjcp.org\/style\/2026\/M1\/M1A\/dry-mead\//);
        assert.doesNotMatch(result.answer as string, /Polish/);
    }
});


test("short explanation follow-ups retain classification tools without crossing a topic pivot", async () => {
    const { isBjcpCategoryRequest } = await import("../src/index");
    const category = [
        { role: "user", content: "What BJCP category fits my key lime pie recipe and why?" },
        { role: "assistant", content: "Best fit: M4F Experimental Mead." },
    ];
    for (const content of ["why", "Why?", "Can you explain that?", "How so?"]) {
        assert.equal(isBjcpCategoryRequest([...category, { role: "user", content }]), true, content);
    }
    const pivot = [...category, { role: "user", content: "How should I troubleshoot slow fermentation?" },
        { role: "assistant", content: "Check the temperature." }, { role: "user", content: "Why?" }];
    assert.equal(isBjcpCategoryRequest(pivot), false);
    assert.equal(isBjcpCategoryRequest([{ role: "user", content: "Why?" }]), false);
});
