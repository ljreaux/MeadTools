import { bjcpChatStore, bjcpChatCors, bjcpBearer } from "@/lib/bjcp-chat-service";
import { bjcpErrorResponse, bjcpIpHash } from "@/lib/bjcp-http";
export const runtime = "nodejs";
export const maxDuration = 45;
/**
 * Delete the current BJCP chat session
 * @description Restricted BJCP 2026 helper. Requires an approved Origin and a BJCP session bearer token.
 * @response 204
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
export async function DELETE(request: Request) {
    let headers: Record<string, string> = { "Cache-Control": "no-store", "Vary": "Origin" };
    try {
        headers = bjcpChatCors(request);
        await bjcpChatStore.remove(bjcpBearer(request), bjcpIpHash(request), request.headers.get("origin")!);
        return new Response(null, { status: 204, headers });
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
