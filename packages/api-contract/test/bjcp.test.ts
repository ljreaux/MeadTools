import assert from "node:assert/strict";
import test from "node:test";
import { bjcpClassifyRequestBodySchema, bjcpChatTurnRequestBodySchema, bjcpCatalogResponseSchema, bjcpChatSessionResponseSchema, bjcpChatTurnResponseSchema } from "../src/zod/bjcp";
test("BJCP public requests are strict, edition-specific and bounded", () => {
    assert.ok(bjcpClassifyRequestBodySchema.safeParse({ contractVersion: 1, edition: "2026", ingredients: [] }).success);
    for (const value of [{ contractVersion: 1, edition: "2015", ingredients: [] }, { contractVersion: 1, edition: "2026", ingredients: [], userId: 1 }])
        assert.equal(bjcpClassifyRequestBodySchema.safeParse(value).success, false);
    const id = "00000000-0000-4000-8000-000000000001";
    assert.ok(bjcpChatTurnRequestBodySchema.safeParse({ requestId: id, message: "Pear mead" }).success);
    for (const value of [{ requestId: id, message: "x".repeat(2001) }, { requestId: id, message: "Pear", history: [] }])
        assert.equal(bjcpChatTurnRequestBodySchema.safeParse(value).success, false);
    assert.equal(bjcpCatalogResponseSchema.safeParse({ contractVersion: 1, edition: "2026", catalogVersion: "test", ingredients: [{ id: 42 }] }).success, false);
});

test("anonymous session and turn responses bound the initial message plus two follow-ups", () => {
    const session = { token: "fixture", expiresAt: "2026-12-02T23:30:00.000Z", remainingTurns: 3 };
    assert.ok(bjcpChatSessionResponseSchema.safeParse(session).success);
    assert.equal(bjcpChatSessionResponseSchema.safeParse({ ...session, remainingTurns: 4 }).success, false);
    const turn = { requestId: "00000000-0000-4000-8000-000000000001", answer: "More details?", classification: null, questions: ["Which fruit?"], usage: { remainingTurns: 2 }, expiresAt: session.expiresAt };
    assert.ok(bjcpChatTurnResponseSchema.safeParse(turn).success);
    assert.equal(bjcpChatTurnResponseSchema.safeParse({ ...turn, usage: { remainingTurns: 4 } }).success, false);
});
