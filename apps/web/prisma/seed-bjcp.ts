import type { PrismaClient } from "@prisma/client";
import manifest from "../../../packages/bjcp-domain/src/catalog-manifest.json";
/** Add the public catalog to normal local development without overwriting existing records. */
export async function seedBjcpCatalog(prisma: PrismaClient) {
    await prisma.bjcpIngredient.createMany({ data: manifest.map(x => ({ id: x.id, label: x.label, value: x.value, category: x.legacyCategory })), skipDuplicates: true });
    const rows = await prisma.bjcpIngredient.findMany();
    const byId = new Map(manifest.map(x => [x.id, x]));
    const legacy: Record<string, string> = { Berry: "berry", Cyser: "pome", Melomel: "fruit", Pyment: "grape", "Stone Fruit": "stone", shv: "shv", experimental: "experimental" };
    for (const row of rows) {
        const m = byId.get(row.id);
        const known = m && m.label === row.label && m.value === row.value;
        const group = row.category ? legacy[row.category] ?? null : null;
        await prisma.bjcpIngredientClassification.createMany({ skipDuplicates: true, data: [
                { ingredient_id: row.id, edition: "2015", status: group ? "reviewed" : "unknown", group, legacy_category: row.category, reviewed_at: group ? new Date() : null },
                { ingredient_id: row.id, edition: "2026", status: known ? m.status : "unknown", group: known ? m.group : null, process_kind: known ? m.processKind : null, source_url: known ? m.sourceUrl : null, notes: known ? m.notes : "Not covered by the reviewed UUID manifest; requires review.", reviewed_at: known && ["reviewed", "process"].includes(m.status) ? new Date() : null },
            ] });
    }
    // New environments use the env flag for activation; reseeding must never
    // undo an operator's existing emergency shutoff.
    await prisma.bjcpChatControl.upsert({ where: { id: true }, create: { id: true, enabled: true }, update: {} });
}
