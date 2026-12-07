import prisma from "../prisma";

export const getIngredients = async () => {
  const rows = await prisma.bjcpIngredient.findMany({select: {
    id: true, created_at: true, label: true, category: true, value: true,
    classifications: {where: {edition: "2026"}, select: {status: true, group: true, process_kind: true}},
  }});
  return rows.map(({classifications, ...legacy}) => {
    const c = classifications[0];
    const category2026 = c?.status === "reviewed" ? c.group : c?.status === "process" && ["bochet", "barrel"].includes(c.process_kind ?? "") ? c.process_kind : null;
    return {...legacy, category2026};
  });
};

export async function createIngredients(
  data: {
    label: string;
    category: string;
    value: string;
  }[]
) {
  return prisma.bjcpIngredient.createMany({
    data,
    skipDuplicates: true, // optional: prevents errors on duplicates
  });
}
