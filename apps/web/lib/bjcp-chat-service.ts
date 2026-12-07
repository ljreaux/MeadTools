import "server-only";
import { bjcpAnonymousLimits, runBjcpChat, BjcpChatLimitError } from "@meadtools/bjcp-domain";
import { bjcpChatTurnResponseSchema } from "@meadtools/api-contract/bjcp";
import prisma from "./prisma";
import { readBjcpCatalog } from "./bjcp-catalog";
import { BjcpHttpError } from "./bjcp-http";
import { bjcpTokenCost, createBjcpChatStore } from "./bjcp-chat-store";
import { OpenAIChatClient } from "./ai/openai";
import { getBjcpModelSettings } from "./ai/bjcp-chat-config";
import type { ChatMessage } from "./ai/chat-model";
export const bjcpChatStore = createBjcpChatStore(prisma);
export function getBjcpChatConfig() {
    const key = process.env.BJCP_OPENAI_API_KEY?.trim();
    const secret = process.env.BJCP_CHAT_ABUSE_SECRET;
    if (process.env.BJCP_CHAT_ENABLED !== "true" || !key || !secret || secret.length < 32)
        throw new BjcpHttpError(503, "CHAT_DISABLED", "BJCP chat is currently unavailable. The deterministic helper remains available.");
    return { key, ...getBjcpModelSettings() };
}
export function bjcpChatCors(request: Request) {
    const origin = request.headers.get("origin");
    const allowed = (process.env.BJCP_CHAT_ALLOWED_ORIGINS ?? "").split(",").map(x => x.trim()).filter(Boolean);
    if (!origin || !allowed.includes(origin))
        throw new BjcpHttpError(403, "ORIGIN_NOT_ALLOWED", "This client origin is not approved for BJCP chat.");
    return { "Access-Control-Allow-Origin": origin, "Vary": "Origin", "Access-Control-Allow-Methods": "POST,DELETE,OPTIONS", "Access-Control-Allow-Headers": "Authorization,Content-Type", "Access-Control-Expose-Headers": "Retry-After", "Cache-Control": "no-store" };
}
export function bjcpBearer(request: Request) {
    const authorization = request.headers.get("authorization") ?? "";
    if (!/^Bearer bjcp_[A-Za-z0-9_-]{43}$/.test(authorization))
        throw new BjcpHttpError(401, "INVALID_SESSION", "A BJCP session bearer token is required.");
    return authorization.slice(7);
}
export async function submitBjcpChatTurn(token: string, ip: string, origin: string, input: {
    requestId: string;
    message: string;
}, deadline?: AbortSignal) {
    const config = getBjcpChatConfig();
    const signal = AbortSignal.any([AbortSignal.timeout(bjcpAnonymousLimits.timeoutMs), ...(deadline ? [deadline] : [])]);
    if (signal.aborted)
        throw new BjcpHttpError(504, "TIMEOUT", "BJCP chat timed out.");
    const work = async () => {
        const pricing = await prisma.credit_pricing_versions.findFirst({ where: { provider: "openai", model: config.model, effective_at: { lte: new Date() }, OR: [{ retired_at: null }, { retired_at: { gt: new Date() } }] }, orderBy: { effective_at: "desc" } });
        if (!pricing || pricing.uncached_input_picousd_per_million_tokens <= BigInt(0) || pricing.output_picousd_per_million_tokens <= BigInt(0))
            throw new BjcpHttpError(503, "SERVICE_UNAVAILABLE", "Reviewed model pricing is unavailable.");
        signal.throwIfAborted();
        // Price every input token at the higher cache-write bound. Cached reads may
        // be cheaper, but anonymous admission must not depend on getting a cache hit.
        const price = { model: config.model, version: `${pricing.version}:input-125pct`, input: (pricing.uncached_input_picousd_per_million_tokens * BigInt(125) + BigInt(99)) / BigInt(100), output: pricing.output_picousd_per_million_tokens };
        const admission = await bjcpChatStore.admit(token, ip, origin, input.requestId, input.message, price);
        if ("replay" in admission)
            return admission.replay;
        try {
            const catalog = await readBjcpCatalog();
            const client = new OpenAIChatClient({ apiKey: config.key, model: config.model, fetcher: async (url, init) => {
                    const response = await fetch(url, { ...init, signal: init?.signal ? AbortSignal.any([signal, init.signal]) : signal });
                    if (response.ok) {
                        const body = await response.clone().json();
                        if (!body.usage || !Number.isInteger(body.usage.input_tokens) || body.usage.input_tokens <= 0 || !Number.isInteger(body.usage.output_tokens) || body.usage.output_tokens < 0)
                            throw new Error("Provider usage is unavailable; retain reservation.");
                    }
                    return response;
                } });
            const outcome = await runBjcpChat({ catalog, history: admission.history, signal,
                beforeProviderCall: async () => { getBjcpChatConfig(); await bjcpChatStore.checkEnabled(); signal.throwIfAborted(); },
                client: { complete: request => client.complete({ ...request, messages: request.messages as ChatMessage[], tools: [...request.tools], toolChoice: request.tools.length ? "required" : "none", reasoningEffort: config.reasoningEffort, userId: 0 }) },
            });
            const response = bjcpChatTurnResponseSchema.parse({ requestId: input.requestId, answer: outcome.answer, classification: outcome.classification, questions: outcome.questions, usage: { remainingTurns: admission.remainingTurns }, expiresAt: admission.session.expires_at.toISOString() });
            await bjcpChatStore.finish(admission.turn.id, response, admission.history, bjcpTokenCost(outcome.usage.inputTokens, outcome.usage.outputTokens, price));
            // Metadata only; no prompts, transcripts, keys or IPs.
            console.info(`BJCP anonymous turn completed ${JSON.stringify({ classified: outcome.classification?.status === "classified", failureCode: outcome.failureCode, validationStage: outcome.validationStage, validationIssues: outcome.validationIssues, inputTokens: outcome.usage.inputTokens, outputTokens: outcome.usage.outputTokens })}`);
            return response;
        }
        catch (error) {
            await bjcpChatStore.fail(admission.turn.id);
            if (error instanceof BjcpChatLimitError)
                throw new BjcpHttpError(413, "CONTEXT_LIMIT", "This conversation exceeds the bounded chat context. Start a new, shorter description.");
            throw error;
        }
    };
    let abortHandler: (() => void) | undefined;
    try {
        return await Promise.race([work(), new Promise<never>((_, reject) => {
                abortHandler = () => reject(new BjcpHttpError(504, "TIMEOUT", "BJCP chat timed out. The request may have consumed a turn; avoid automatic retries."));
                signal.addEventListener("abort", abortHandler, { once: true });
            })]);
    }
    finally {
        if (abortHandler)
            signal.removeEventListener("abort", abortHandler);
    }
}
