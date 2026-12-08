// Local-only native streaming verification. All model-turn POSTs are mocked;
// account reads and owner checks still use the normal local backend/database.
import http from "node:http";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

const upstream = new URL(process.argv[2] ?? "http://127.0.0.1:3002");
const controlFile = process.argv[3];
const draftFile = process.argv[4];
const draftIds = new Map();
if (!["localhost", "127.0.0.1"].includes(upstream.hostname) || upstream.protocol !== "http:") {
  throw new Error("Fixture upstream must be a local HTTP development server.");
}
const fixtures = new Map();
let turns = 0, deterministicTurns = 0;
const stamp = () => new Date().toISOString();
function respond(res, status, value) {
  res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(value));
}
async function backend(req, path, body) {
  const headers = { ...req.headers };
  delete headers.host; delete headers["content-length"]; delete headers.connection;
  return fetch(new URL(path, upstream), { method: req.method, headers, body });
}
function merge(page, fixture) {
  if (!fixture) return page;
  return { ...page, conversation: { ...page.conversation, messageCount: page.conversation.messageCount + fixture.length },
    messages: [...page.messages, ...fixture] };
}
const server = http.createServer(async (req, res) => {
  try {
    const parts = [];
    for await (const part of req) { parts.push(part); if (parts.reduce((n, p) => n + p.length, 0) > 150_000) return respond(res, 413, { error: "Request too large" }); }
    const body = parts.length ? Buffer.concat(parts) : undefined;
    const path = new URL(req.url, upstream);
    if (req.method === "POST" && path.pathname === "/api/chat/recipe") {
      const input = JSON.parse(body?.toString() ?? "{}");
      const { conversationId, clientMessageId } = input.forwardedProps ?? {};
      const owner = await fetch(new URL(`/api/chat/conversations/${encodeURIComponent(conversationId)}`, upstream), {
        headers: req.headers.authorization ? { authorization: req.headers.authorization } : {}
      });
      if (!owner.ok) return respond(res, owner.status, { error: "Conversation unavailable" });
      const page = await owner.json();
      if (page.conversation.state !== "active") return respond(res, 409, { error: "Conversation is archived" });
      const text = input.messages?.at(-1)?.content;
      if (typeof text !== "string" || !clientMessageId) return respond(res, 400, { error: "Invalid test turn" });
      turns++;
      const mode = controlFile ? (await readFile(controlFile, "utf8")).trim() : "success";
      // The sole pass-through prompt is guaranteed provider-free by the server's
      // deterministic capabilities branch. No arbitrary chat input is forwarded.
      if (mode === "capabilities" && text === "What can you do?") {
        deterministicTurns++;
        const response = await backend(req, req.url, body);
        const headers = Object.fromEntries(response.headers);
        delete headers["content-encoding"]; delete headers["content-length"]; delete headers["transfer-encoding"];
        res.writeHead(response.status, headers);
        if (response.body) { for await (const bytes of response.body) { if (!res.destroyed) res.write(bytes); } }
        res.end(); return;
      }
      if (mode === "credits") return respond(res, 402, { error: "Not enough credits", availableCredits: 0, requiredCredits: 67 });
      if (mode === "denied") return respond(res, 403, { error: "Chat unavailable" });
      if (mode === "rate") return respond(res, 429, { error: "Too many requests" });
      const fixture = fixtures.get(conversationId) ?? [];
      if (fixture.some((message) => message.clientMessageId === clientMessageId)) return respond(res, 409, { error: "Message already submitted" });
      const sequence = Math.max(0, ...page.messages.map((item) => item.sequence), ...fixture.map((item) => item.sequence));
      const user = { id: randomUUID(), clientMessageId, role: "user", status: "pending", content: text,
        sequence: sequence + 1, citations: [], createdAt: stamp(), completedAt: null };
      fixture.push(user); fixtures.set(conversationId, fixture);
      const answer = "Fixture answer 🍯 — check fermentation gravity before making an adjustment. [MeadTools](https://meadtools.com)";
      function complete() {
        user.status = "complete"; user.completedAt = stamp();
        fixture.push({ id: randomUUID(), clientMessageId: null, role: "assistant", status: "complete", content: answer,
          sequence: sequence + 2, citations: [{ title: "MeadTools", url: "https://meadtools.com" }], createdAt: stamp(), completedAt: stamp() });
      }
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
      const correlation = { threadId: conversationId, runId: input.runId };
      const event = (value) => { if (!res.destroyed) res.write(`data: ${JSON.stringify(value)}\n\n`); };
      const custom = (name, value) => event({ type: "CUSTOM", name, value });
      event({ type: "RUN_STARTED", ...correlation });
      custom("recipe.tool", { type: "tool_call", toolName: "search_wiki" });
      setTimeout(() => custom("recipe.answer", { type: "answer_delta", delta: "Temporary preview 🍯" }), 500);
      setTimeout(() => { custom("recipe.answer", { type: "answer_reset" }); custom("recipe.answer", { type: "answer_delta", delta: "Revised answer preview 🍯" }); }, 1500);
      setTimeout(() => {
        if (mode === "failure") {
          user.status = "failed"; user.completedAt = stamp();
          event({ type: "RUN_ERROR", ...correlation, message: "Fixture failure" });
        } else {
          complete();
          custom("recipe.tool", { type: "tool_result", toolName: "search_wiki", status: "ok" });
          custom("recipe.turn", { messageId: randomUUID(), result: { answer, toolResults: [], usage: { model: "local-fixture" } } });
          if (mode !== "truncated") event({ type: "RUN_FINISHED", ...correlation });
        }
        if (!res.destroyed) res.end();
      }, mode === "slow" ? 20_000 : 5_000);
      return;
    }
    const response = await backend(req, req.url, body);
    if (req.method === "GET" && /^\/api\/chat\/conversations\/[^/]+$/.test(path.pathname) && response.ok) {
      const page = await response.json();
      const mode = controlFile ? (await readFile(controlFile, "utf8")).trim() : "success";
      if (draftFile && mode.startsWith("draft")) {
        if (mode === "draft-unavailable") return respond(res, 404, { error: "Draft unavailable" });
        const fixture = JSON.parse(await readFile(draftFile, "utf8"));
        const revision = mode === "draft-v2" ? 2 : 1;
        const snapshot = revision === 2 ? fixture.next : fixture.current;
        if (!draftIds.has(page.conversation.id)) draftIds.set(page.conversation.id, randomUUID());
        let savedRecipeId = null;
        if (mode === "draft-saved") {
          const account = await fetch(new URL("/api/auth/account-info", upstream), { headers: req.headers.authorization ? { authorization: req.headers.authorization } : {} });
          if (account.ok) { const owner = await account.json(); savedRecipeId = owner.recipes?.[0]?.id ?? null; }
        }
        page.latestDraft = { id: draftIds.get(page.conversation.id), revision, createdAt: stamp(), savedRecipeId,
          recipeDraftInput: snapshot.recipeDraftInput,
          recipeData: mode === "draft-plan" ? null : mode === "draft-invalid" ? { version: 2 } : snapshot.recipeData };
      }
      return respond(res, 200, merge(page, fixtures.get(page.conversation.id)));
    }
    const headers = Object.fromEntries(response.headers);
    delete headers["content-encoding"]; delete headers["content-length"]; delete headers["transfer-encoding"];
    res.writeHead(response.status, headers); res.end(Buffer.from(await response.arrayBuffer()));
  } catch { if (!res.headersSent) respond(res, 502, { error: "Local fixture backend unavailable" }); else res.end(); }
});
server.listen(3000, "127.0.0.1", () => process.stdout.write("Local chat fixture ready; model-turn POSTs are simulated.\n"));
process.on("SIGTERM", () => { process.stdout.write(`Simulated ${turns - deterministicTurns} turns; forwarded ${deterministicTurns} provider-free capabilities turns.\n`); server.close(); });
