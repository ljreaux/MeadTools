import type { YeastsResponse } from "@meadtools/api-contract/contracts";
import YeastTable from "@/components/yeastTable/YeastTable";

async function fetchYeasts() {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";

  const res = await fetch(`${baseUrl}/api/yeasts`);
  if (!res.ok) {
    throw new Error("Failed to fetch yeasts data");
  }
  return (await res.json()) as YeastsResponse;
}

export default async function YeastsPage() {
  const yeasts = await fetchYeasts();

  return <YeastTable data={yeasts} />;
}
