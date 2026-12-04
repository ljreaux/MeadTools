import { bjcpChatStore, getBjcpChatConfig, bjcpChatCors } from "@/lib/bjcp-chat-service";
import { bjcpErrorResponse, bjcpIpHash, requireEmptyBjcpBody } from "@/lib/bjcp-http";
export const runtime = "nodejs";
export const maxDuration = 45;
/**
 * Create an anonymous BJCP chat session
 * @description Initial description plus two follow-ups (three messages total). Restricted BJCP 2026 helper. Requires an approved Origin.
 * @response 201:BjcpChatSessionResponse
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
    let headers: Record<string, string> = { "Cache-Control": "no-store", "Vary": "Origin" };
    try {
        headers = bjcpChatCors(request);
        await requireEmptyBjcpBody(request, AbortSignal.any([request.signal, AbortSignal.timeout(5000)]));
        getBjcpChatConfig();
        const response = await bjcpChatStore.issue(bjcpIpHash(request), request.headers.get("origin")!);
        return Response.json(response, { status: 201, headers });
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
