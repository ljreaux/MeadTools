import assert from "node:assert/strict";
import test from "node:test";
import manifest from "../src/catalog-manifest.json";
import { runBjcpChat, bjcpAnonymousLimits, bjcpAnonymousTools, BjcpChatLimitError, type BjcpCatalog, type BjcpChatClient } from "../src/index";
const catalog: BjcpCatalog = { contractVersion: 1, edition: "2026", catalogVersion: "test", ingredients: [] };
const tool = (name: string, args: unknown) => ({ message: { role: "assistant" as const, content: null, tool_calls: [{ id: "call-1", type: "function" as const, function: { name, arguments: JSON.stringify(args) } }] }, usage: { inputTokens: 100, outputTokens: 100 } });
const facts = { contractVersion: 1, edition: "2026", compositionComplete: true, ingredients: [{ kind: "custom", name: "Pear", group: "pome", prominence: "noticeable" }], attributes: { sweetness: "dry" } };
test("chat publishes only deterministic categories and official 2026 links", async () => {
    let admitted = 0;
    const result = await runBjcpChat({ catalog, history: [{ role: "user", content: "Pear mead, all additions listed; no special processes." }], beforeProviderCall: async () => { admitted++; }, signal: new AbortController().signal, client: { complete: async () => tool("classify_bjcp_mead", { inputJson: JSON.stringify(facts) }) } });
    assert.equal(admitted, 2);
    assert.equal(result.classification?.recommendation?.code, "M2A");
    assert.ok(result.answer.includes("https://www.bjcp.org/style/2026/M2/M2A/cyser/"));
});
test("private, mutation, lookup injection and model-written category claims cannot escape the allowlist", async () => {
    assert.deepEqual(bjcpAnonymousTools.map(x => x.function.name), ["search_ingredients", "classify_bjcp_mead", "decline_out_of_scope"]);
    for (const name of ["get_recipe", "get_brew", "save_recipe", "fetch_wiki_page", "lookup_bjcp_styles", "__proto__"]) {
        const result = await runBjcpChat({ catalog, history: [], beforeProviderCall: async () => { }, signal: new AbortController().signal, client: { complete: async () => tool(name, { inputJson: JSON.stringify(facts) }) } });
        assert.equal(result.classification, null);
        assert.ok(!result.answer.includes("M2A"));
    }
    const result = await runBjcpChat({ catalog, history: [], beforeProviderCall: async () => { }, signal: new AbortController().signal, client: { complete: async () => ({ message: { role: "assistant", content: "M4C https://evil.test" }, usage: { inputTokens: 100, outputTokens: 100 } }) } });
    assert.ok(!result.answer.includes("evil.test") && !result.answer.includes("M4C"));
});
test("missing sensory facts ask questions, never return an unconditional category", async () => {
    const result = await runBjcpChat({ catalog, history: [], beforeProviderCall: async () => { }, signal: new AbortController().signal, client: { complete: async () => tool("classify_bjcp_mead", { inputJson: JSON.stringify({ ...facts, caramelizedHoney: { used: true, prominence: "unknown" } }) }) } });
    assert.equal(result.classification?.recommendation, null);
    assert.ok(result.questions.length);
});
test("untrusted ingredient names cannot publish arbitrary Markdown links in questions", async () => {
    const unsafe = { ...facts, ingredients: [{ kind: "custom", name: "[ingredient](https://evil.test)", group: null }] };
    const result = await runBjcpChat({ catalog, history: [], beforeProviderCall: async () => { }, signal: new AbortController().signal, client: { complete: async () => tool("classify_bjcp_mead", { inputJson: JSON.stringify(unsafe) }) } });
    assert.equal(result.classification?.recommendation, null);
    assert.ok(!result.answer.includes("https://evil.test"));
});
test("provider dispatch and conversation bounds are enforced before spending", async () => {
    let calls = 0;
    const client: BjcpChatClient = { complete: async () => { calls++; return tool("search_ingredients", { query: "pear" }); } };
    await runBjcpChat({ catalog, history: [], beforeProviderCall: async () => { }, signal: new AbortController().signal, client });
    assert.equal(calls, 3);
    calls = 0;
    await assert.rejects(runBjcpChat({ catalog, history: [{ role: "user", content: "a".repeat(bjcpAnonymousLimits.inputBytesPerCall + 1) }], beforeProviderCall: async () => { }, signal: new AbortController().signal, client }), BjcpChatLimitError);
    assert.equal(calls, 0);
    await assert.rejects(runBjcpChat({ catalog, history: [], beforeProviderCall: async () => { throw new Error("disabled"); }, signal: new AbortController().signal, client }), /disabled/);
    assert.equal(calls, 0);
});
test("aborted work and invalid token usage retain uncertainty rather than settle zero", async () => {
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(runBjcpChat({ catalog, history: [], beforeProviderCall: async () => { }, signal: controller.signal, client: { complete: async () => { throw new Error("must not call"); } } }));
    await assert.rejects(runBjcpChat({ catalog, history: [], beforeProviderCall: async () => { }, signal: new AbortController().signal, client: { complete: async () => ({ ...tool("classify_bjcp_mead", { inputJson: JSON.stringify(facts) }), usage: { inputTokens: bjcpAnonymousLimits.inputTokensPerCall + 1, outputTokens: 1 } }) } }), BjcpChatLimitError);
});

test("invalid structured facts can be repaired within the existing provider-call bound", async () => {
    let calls = 0;
    const result = await runBjcpChat({ catalog, history: [], beforeProviderCall: async () => {}, signal: new AbortController().signal,
        client: { complete: async request => {
            calls++;
            if (!request.tools.length) return { message: { role: "assistant", content: "The noticeable pear places this among pome-fruit meads." }, usage: { inputTokens: 100, outputTokens: 100 } };
            if (calls === 1) return tool("classify_bjcp_mead", { inputJson: JSON.stringify({ ...facts, attributes: { sweetness: "sweett" } }) });
            assert.match(request.messages.at(-1)?.content ?? "", /invalid_classification_input/);
            assert.ok(!(request.messages.at(-1)?.content ?? "").includes("sweett"));
            return tool("classify_bjcp_mead", { inputJson: JSON.stringify(facts) });
        } } });
    assert.equal(calls, 3);
    assert.equal(result.classification?.recommendation?.code, "M2A");
});

test("schema repair supplies allowed fields, enum values and types without echoing rejected data", async () => {
    const variants = [
        { args: { inputJson: JSON.stringify({ ...facts, unexpectedPrivateField: "secret-test-value" }) }, check: (feedback: {issues: {allowedFields?: string[]}[]}) => assert.ok(feedback.issues.some(x => x.allowedFields?.includes("ingredients"))) },
        { args: { inputJson: JSON.stringify({ ...facts, attributes: { sweetness: "secret-test-value" } }) }, check: (feedback: {issues: {allowedValues?: string[]}[]}) => assert.ok(feedback.issues.some(x => x.allowedValues?.includes("semi_sweet"))) },
        { args: { inputJson: JSON.stringify({ ...facts, aging: null }) }, check: (feedback: {issues: {expected?: string}[]}) => assert.ok(feedback.issues.some(x => x.expected === "object")) },
        { args: facts, check: (feedback: {issues: {allowedFields?: string[]}[]}) => assert.ok(feedback.issues.some(x => x.allowedFields?.includes("inputJson"))) },
    ];
    for (const variant of variants) {
        let calls = 0;
        const result = await runBjcpChat({ catalog, history: [], beforeProviderCall: async () => {}, signal: new AbortController().signal,
            client: { complete: async request => {
                if (!request.tools.length) return { message: { role: "assistant", content: "The noticeable pome fruit supports this category." }, usage: { inputTokens: 100, outputTokens: 100 } };
                if (++calls === 1) return tool("classify_bjcp_mead", variant.args);
                const text = request.messages.at(-1)!.content!;
                assert.doesNotMatch(text, /secret-test-value|unexpectedPrivateField/);
                variant.check(JSON.parse(text));
                return tool("classify_bjcp_mead", { inputJson: JSON.stringify(facts) });
            } } });
        assert.equal(calls, 2);
        assert.equal(result.classification?.recommendation?.code, "M2A");
    }
});

test("output exhaustion has a distinct diagnostic and truncated explanations are discarded", async () => {
    const exhausted = await runBjcpChat({ catalog, history: [], beforeProviderCall: async () => {}, signal: new AbortController().signal,
        client: { complete: async () => ({ finishReason: "length", message: { role: "assistant", content: null }, usage: { inputTokens: 100, outputTokens: 600 } }) } });
    assert.equal(exhausted.failureCode, "provider_output_limit");
    assert.equal(exhausted.classification, null);
    const result = await runBjcpChat({ catalog, history: [], beforeProviderCall: async () => {}, signal: new AbortController().signal,
        client: { complete: async request => request.tools.length ? tool("classify_bjcp_mead", { inputJson: JSON.stringify(facts) }) : { finishReason: "length", message: { role: "assistant", content: "This sentence was cut off because" }, usage: { inputTokens: 100, outputTokens: 600 } } } });
    assert.equal(result.classification?.recommendation?.code, "M2A");
    assert.doesNotMatch(result.answer, /cut off/);
    assert.equal(result.usage.outputTokens, 700);
});

test("repeated invalid facts stop after three attempts with a safe diagnostic code", async () => {
    let calls = 0;
    const result = await runBjcpChat({ catalog, history: [], beforeProviderCall: async () => {}, signal: new AbortController().signal,
        client: { complete: async () => { calls++; return tool("classify_bjcp_mead", { inputJson: "{" }); } } });
    assert.equal(calls, 3);
    assert.equal(result.classification, null);
    assert.equal(result.failureCode, "invalid_classification_input");
    assert.match(result.answer, /couldn't complete a reliable classification/);
    assert.deepEqual(result.questions, []);
    assert.doesNotMatch(result.answer, /Describe your mead's ingredients/);
});

test("two ingredient lookups and classification fit the existing anonymous input bounds", async () => {
    let calls = 0;
    const result = await runBjcpChat({ catalog: { ...catalog, ingredients: manifest as BjcpCatalog["ingredients"] }, history: [{ role: "user", content: "Apple cinnamon mead" }], beforeProviderCall: async () => {}, signal: new AbortController().signal,
        client: { complete: async () => ++calls <= 2 ? tool("search_ingredients", { query: calls === 1 ? "apple" : "cinnamon" }) : tool("classify_bjcp_mead", { inputJson: JSON.stringify(facts) }) } });
    assert.equal(calls, 4);
    assert.equal(result.classification?.recommendation?.code, "M2A");
});

test("a tool-grounded explanation answers why and accounts for both provider calls", async () => {
    let calls = 0;
    const result = await runBjcpChat({ catalog, history: [{ role: "user", content: "Pear mead, dry, no other additions." }, { role: "assistant", content: "Best fit: M2A Cyser." }, { role: "user", content: "Why?" }], beforeProviderCall: async () => {}, signal: new AbortController().signal,
        client: { complete: async request => {
            calls++;
            if (request.tools.length) return tool("classify_bjcp_mead", { inputJson: JSON.stringify(facts) });
            assert.match(request.messages[0].content!, /tool alone determines categories/);
            assert.ok(request.messages.some(x => x.content === "Why?"));
            const grounded = JSON.parse(request.messages.at(-1)!.content!).authoritativeToolResult;
            assert.equal(grounded.recommendation.code, "M2A");
            assert.ok(grounded.reasons.some((x: { code: string }) => x.code === "FRUIT_GROUPS"));
            return { message: { role: "assistant", content: "Pear is a pome fruit, so its noticeable character supports M2A. Your dry finish describes sweetness within that category." }, usage: { inputTokens: 200, outputTokens: 50 } };
        } } });
    assert.equal(calls, 2);
    assert.match(result.answer, /Pear is a pome fruit/);
    assert.match(result.answer, /https:\/\/www.bjcp.org\/style\/2026\/M2\/M2A\/cyser\//);
    assert.deepEqual(result.usage, { inputTokens: 300, outputTokens: 150 });
});

test("unusable explanations retain the tool answer and cannot add category codes or links", async () => {
    for (const prose of ["Enter M4F instead.", "Use [Cyser](https://example.com).", "Download HTTPS://www.bjcp.org/guidelines.pdf", "See www.example.com", "<a href='/wrong'>category</a>", ""]) {
        const result = await runBjcpChat({ catalog, history: [], beforeProviderCall: async () => {}, signal: new AbortController().signal,
            client: { complete: async request => request.tools.length ? tool("classify_bjcp_mead", { inputJson: JSON.stringify(facts) }) : { message: { role: "assistant", content: prose }, usage: { inputTokens: 100, outputTokens: 100 } } } });
        assert.equal(result.classification?.recommendation?.code, "M2A");
        assert.doesNotMatch(result.answer, /M4F|example.com|guidelines.pdf|<a/);
        assert.equal(result.answer.split("\n\n").length, 1);
        assert.deepEqual(result.usage, { inputTokens: 200, outputTokens: 200 });
    }
});

test("uncertain tool results stay uncertain while the explanation can focus a question", async () => {
    const result = await runBjcpChat({ catalog, history: [{ role: "user", content: "Pear bochet. Why does caramelization matter?" }], beforeProviderCall: async () => {}, signal: new AbortController().signal,
        client: { complete: async request => request.tools.length ? tool("classify_bjcp_mead", { inputJson: JSON.stringify({ ...facts, caramelizedHoney: { used: true, prominence: "unknown" } }) }) : { message: { role: "assistant", content: "The tool needs to know whether caramelized honey contributes noticeable character before it can settle the category. Is that character noticeable?" }, usage: { inputTokens: 100, outputTokens: 100 } } } });
    assert.equal(result.classification?.recommendation, null);
    assert.match(result.answer, /before it can settle the category/);
    assert.ok(result.questions.length);
});

test("explanation dispatch rechecks enablement and unknown provider costs are not settled", async () => {
    let dispatches = 0;
    await assert.rejects(runBjcpChat({ catalog, history: [], beforeProviderCall: async () => { if (++dispatches === 2) throw Error("disabled"); }, signal: new AbortController().signal,
        client: { complete: async () => tool("classify_bjcp_mead", { inputJson: JSON.stringify(facts) }) } }), /disabled/);
    await assert.rejects(runBjcpChat({ catalog, history: [], beforeProviderCall: async () => {}, signal: new AbortController().signal,
        client: { complete: async request => { if (!request.tools.length) throw Error("unknown provider cost"); return tool("classify_bjcp_mead", { inputJson: JSON.stringify(facts) }); } } }), /unknown provider cost/);
});

test("an empty optional experimental description from model extraction does not block ordinary fruit mead", async () => {
    let calls = 0;
    const result = await runBjcpChat({ catalog, history: [{ role: "user", content: "Sweet no-water raspberry mead" }], beforeProviderCall: async () => {}, signal: new AbortController().signal,
        client: { complete: async () => { calls++; return tool("classify_bjcp_mead", { inputJson: JSON.stringify({ contractVersion: 1, edition: "2026", ingredients: [{ kind: "custom", name: "Raspberry", group: "berry" }], attributes: { sweetness: "sweet" }, experimentalDescription: "" }) }); } } });
    assert.equal(calls, 2);
    assert.equal(result.classification?.recommendation?.code, "M2C");
});

test("ingredient searches leave the final allowed call for classification", async () => {
    let calls = 0;
    const offered: string[][] = [];
    const result = await runBjcpChat({ catalog, history: [{ role: "user", content: "Raspberry cheesecake mead with lactose and other dessert ingredients." }],
        beforeProviderCall: async () => {}, signal: new AbortController().signal,
        client: { complete: async request => {
            calls++;
            offered.push(request.tools.map(x => x.function.name));
            if (request.tools.some(x => x.function.name === "search_ingredients"))
                return tool("search_ingredients", { query: calls === 1 ? "raspberry" : "cream cheese powder" });
            return tool("classify_bjcp_mead", { inputJson: JSON.stringify({ contractVersion: 1, edition: "2026", ingredients: [{ kind: "custom", name: "Lactose", group: "experimental" }] }) });
        } },
    });
    assert.equal(calls, 4);
    assert.deepEqual(offered[2], ["classify_bjcp_mead"]);
    assert.deepEqual(offered[3], []);
    assert.equal(result.classification?.recommendation?.code, "M4F");
});
