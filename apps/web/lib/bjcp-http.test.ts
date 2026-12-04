import assert from "node:assert/strict";
import test from "node:test";
import { bjcpIpHash, requireEmptyBjcpBody, readBjcpJson, bjcpErrorResponse, bjcpPublicCors } from "./bjcp-http";
const env = { NODE_ENV: "production", VERCEL: "1", BJCP_CHAT_ABUSE_SECRET: "synthetic-test-secret-at-least-32-characters" };
const request = (ip: string, spoof = "203.0.113.77") => new Request("https://example.test", { headers: { "x-vercel-forwarded-for": ip, "x-forwarded-for": spoof } });
test("IP quota identity uses trusted deployment metadata and normalized IPv4/IPv6", () => {
    assert.equal(bjcpIpHash(request("192.0.2.1"), env), bjcpIpHash(request("::ffff:192.0.2.1"), env));
    assert.equal(bjcpIpHash(request("2001:db8::1"), env), bjcpIpHash(request("2001:0db8:0:0:0:0:0:1"), env));
    assert.equal(bjcpIpHash(request("192.0.2.1", "spoof-a"), env), bjcpIpHash(request("192.0.2.1", "spoof-b"), env));
    assert.throws(() => bjcpIpHash(new Request("https://example.test", { headers: { "x-forwarded-for": "192.0.2.1" } }), env));
    assert.throws(() => bjcpIpHash(request("192.0.2.1"), { ...env, VERCEL: "0" }));
});
test("JSON size checks cover actual bytes and absent/spoofed Content-Length", async () => {
    const req = (body: string, headers: Record<string, string> = {}) => new Request("https://example.test", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body });
    assert.deepEqual(await readBjcpJson(req('{"a":1}'), 20), { a: 1 });
    await assert.rejects(readBjcpJson(req('{"a":"' + "x".repeat(50) + '"}', { "Content-Length": "1" }), 20), (e: unknown) => (e as {
        status: number;
    }).status === 413);
    await assert.rejects(readBjcpJson(req("bad"), 20), (e: unknown) => (e as {
        status: number;
    }).status === 400);
    const response = bjcpErrorResponse(new Error("private raw database error"), bjcpPublicCors);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), "*");
    assert.ok(!(await response.text()).includes("private raw"));
});
test("a stalled request body cannot hold a chat request indefinitely", async () => {
    const request = new Request("https://example.test", { method: "POST", headers: { "Content-Type": "application/json" }, body: new ReadableStream<Uint8Array>({ start() { } }), duplex: "half" } as RequestInit);
    const controller = new AbortController();
    const promise = readBjcpJson(request, 8192, controller.signal);
    controller.abort();
    await assert.rejects(promise, (e: unknown) => (e as {
        status: number;
    }).status === 504);
});

test("bodyless session requests accept Next.js empty streams and reject actual payloads", async () => {
    await requireEmptyBjcpBody(new Request("https://example.test", { method: "POST" }));
    const empty = new Request("https://example.test", { method: "POST", body: new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new Uint8Array()); controller.close(); } }), duplex: "half" } as RequestInit);
    assert.ok(empty.body);
    await requireEmptyBjcpBody(empty);
    for (const body of ["{}", " ", "x"]) {
        const request = new Request("https://example.test", { method: "POST", body, headers: { "Content-Length": "0" } });
        await assert.rejects(requireEmptyBjcpBody(request), (error: unknown) => (error as {status:number}).status === 400);
    }
});
test("an unfinished empty session body is bounded by the deadline", async () => {
    const controller = new AbortController();
    const request = new Request("https://example.test", { method: "POST", body: new ReadableStream<Uint8Array>({ start() {} }), duplex: "half" } as RequestInit);
    const pending = requireEmptyBjcpBody(request, controller.signal);
    controller.abort();
    await assert.rejects(pending, (error: unknown) => (error as {status:number}).status === 504);
});
