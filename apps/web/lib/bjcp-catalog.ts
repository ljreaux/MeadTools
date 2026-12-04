import "server-only";
import { createHash } from "node:crypto";
import prisma from "@/lib/prisma";
import { bjcpCatalogSchema, type BjcpCatalog } from "@meadtools/bjcp-domain";
export async function readBjcpCatalog(): Promise<BjcpCatalog> {
    const rows = await prisma.bjcpIngredient.findMany({
        orderBy: { id: "asc" },
        select: { id: true, label: true, value: true, classifications: { where: { edition: "2026" },
                select: { status: true, group: true, process_kind: true, source_url: true, notes: true } } },
    });
    if (!rows.length)
        throw new Error("BJCP catalog is empty.");
    const ingredients = rows.map(row => {
        const classification = row.classifications[0];
        return { id: row.id, label: row.label, value: row.value, status: classification?.status ?? "unknown",
            group: classification?.group ?? null, processKind: classification?.process_kind ?? null,
            sourceUrl: classification?.source_url ?? null, notes: classification?.notes ?? null };
    });
    return bjcpCatalogSchema.parse({ contractVersion: 1, edition: "2026",
        catalogVersion: createHash("sha256").update(JSON.stringify(ingredients)).digest("hex"), ingredients });
}
