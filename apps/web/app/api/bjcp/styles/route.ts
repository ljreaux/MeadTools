import { bjcpStyles, bjcpRulesVersion } from "@meadtools/bjcp-domain";
import { bjcpErrorResponse, bjcpPublicCors, BjcpHttpError } from "@/lib/bjcp-http";
/**
 * Read 2026 BJCP mead styles
 * @description Public official category links and separate entry requirements. Requires edition=2026.
 * @response 200:BjcpStylesResponse
 * @responseSet none
 * @add 400:BjcpErrorResponse
 * @tag BJCP
 * @openapi
 */
export function GET(request: Request) {
    if (new URL(request.url).searchParams.get("edition") !== "2026")
        return bjcpErrorResponse(new BjcpHttpError(400, "INVALID_INPUT", "Specify edition=2026."), bjcpPublicCors);
    return Response.json({ contractVersion: 1, edition: "2026", rulesVersion: bjcpRulesVersion, styles: Object.values(bjcpStyles) }, { headers: { ...bjcpPublicCors, "Cache-Control": "public, max-age=3600" } });
}
/** @ignore */
export function OPTIONS() { return new Response(null, { status: 204, headers: bjcpPublicCors }); }
