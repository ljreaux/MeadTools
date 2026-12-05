import { readBjcpCatalog } from "@/lib/bjcp-catalog";
import { bjcpErrorResponse, bjcpPublicCors, BjcpHttpError } from "@/lib/bjcp-http";
/**
 * Read the versioned BJCP ingredient catalog
 * @description Public 2026 classifications with stable BJCP UUIDs and explicit uncertainty. Requires edition=2026.
 * @response 200:BjcpCatalogResponse
 * @responseSet none
 * @add 400:BjcpErrorResponse
 * @add 503:BjcpErrorResponse
 * @tag BJCP
 * @openapi
 */
export async function GET(request: Request) {
    try {
        if (new URL(request.url).searchParams.get("edition") !== "2026")
            throw new BjcpHttpError(400, "INVALID_INPUT", "Specify edition=2026.");
        const catalog = await readBjcpCatalog();
        return Response.json(catalog, { headers: { ...bjcpPublicCors, ETag: `"${catalog.catalogVersion}"`, "Cache-Control": "public, max-age=60" } });
    }
    catch (error) {
        return bjcpErrorResponse(error, bjcpPublicCors);
    }
}
/** @ignore */
export function OPTIONS() { return new Response(null, { status: 204, headers: bjcpPublicCors }); }
