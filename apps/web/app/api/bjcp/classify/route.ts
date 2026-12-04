import { classifyBjcpMead, bjcpClassificationInputSchema } from "@meadtools/bjcp-domain";
import { readBjcpCatalog } from "@/lib/bjcp-catalog";
import { createBjcpChatStore } from "@/lib/bjcp-chat-store";
import prisma from "@/lib/prisma";
import { bjcpErrorResponse, bjcpIpHash, bjcpPublicCors, BjcpHttpError, readBjcpJson } from "@/lib/bjcp-http";
export const runtime = "nodejs";
/**
 * Classify a mead under BJCP 2026
 * @description Deterministic and read-only; no model or account required. Unknown facts return clarification questions with HTTP 200.
 * @body BjcpClassifyRequestBody
 * @response 200:BjcpClassifyResponse
 * @responseSet none
 * @add 400:BjcpErrorResponse
 * @add 413:BjcpErrorResponse
 * @add 429:BjcpErrorResponse
 * @add 503:BjcpErrorResponse
 * @add 504:BjcpErrorResponse
 * @tag BJCP
 * @openapi
 */
export async function POST(request: Request) {
    try {
        await createBjcpChatStore(prisma).deterministic(bjcpIpHash(request));
        const input = bjcpClassificationInputSchema.safeParse(await readBjcpJson(request, 32768));
        if (!input.success)
            throw new BjcpHttpError(400, "INVALID_INPUT", "Invalid BJCP classification facts.");
        return Response.json(classifyBjcpMead(input.data, await readBjcpCatalog()), { headers: { ...bjcpPublicCors, "Cache-Control": "no-store" } });
    }
    catch (error) {
        return bjcpErrorResponse(error, bjcpPublicCors);
    }
}
/** @ignore */
export function OPTIONS() { return new Response(null, { status: 204, headers: bjcpPublicCors }); }
