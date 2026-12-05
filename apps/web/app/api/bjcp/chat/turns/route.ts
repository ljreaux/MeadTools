import { bjcpChatCors, bjcpBearer, submitBjcpChatTurn } from "@/lib/bjcp-chat-service";
import { bjcpErrorResponse, bjcpIpHash, BjcpHttpError, readBjcpJson } from "@/lib/bjcp-http";
import { bjcpChatTurnRequestBodySchema } from "@meadtools/api-contract/bjcp";
export const runtime = "nodejs";
export const maxDuration = 45;
/**
 * Classify a described mead through anonymous chat
 * @description Restricted BJCP 2026 helper. Requires an approved Origin and a BJCP session bearer token. Each session allows an initial description and two follow-ups.
 * @body BjcpChatTurnRequestBody
 * @response 200:BjcpChatTurnResponse
 * @responseSet none
 * @add 400:BjcpErrorResponse
 * @add 401:BjcpErrorResponse
 * @add 403:BjcpErrorResponse
 * @add 409:BjcpErrorResponse
 * @add 413:BjcpErrorResponse
 * @add 429:BjcpErrorResponse
 * @add 503:BjcpErrorResponse
 * @add 504:BjcpErrorResponse
 * @tag BJCP
 * @openapi
 */
export async function POST(request: Request) {
    const deadline = AbortSignal.any([request.signal, AbortSignal.timeout(30000)]);
    let headers: Record<string, string> = { "Cache-Control": "no-store", "Vary": "Origin" };
    try {
        headers = bjcpChatCors(request);
        const input = bjcpChatTurnRequestBodySchema.safeParse(await readBjcpJson(request, 8192, deadline));
        if (!input.success)
            throw new BjcpHttpError(400, "INVALID_INPUT", "Invalid chat request.");
        const response = await submitBjcpChatTurn(bjcpBearer(request), bjcpIpHash(request), request.headers.get("origin")!, input.data, deadline);
        return Response.json(response, { headers });
    }
    catch (error) {
        return bjcpErrorResponse(error, headers);
    }
}
/** @ignore */
export function OPTIONS(request: Request) { try {
    return new Response(null, { status: 204, headers: bjcpChatCors(request) });
}
catch (error) {
    return bjcpErrorResponse(error, { "Vary": "Origin" });
} }
