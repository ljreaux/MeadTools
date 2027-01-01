import { NextRequest, NextResponse } from "next/server";
import {
  adminPremiumQueryParamsSchema,
  adminPremiumReportResponseSchema,
} from "@meadtools/api-contract/admin";
import { PremiumAdministrationError } from "@meadtools/premium-domain";
import { verifyAdmin } from "@/lib/userAccessFunctions";
import { getAdminPremiumReport } from "@/lib/db/admin-premium";

export const dynamic = "force-dynamic";
/** Staff-only Premium reporting. @ignore */
export async function GET(request: NextRequest) {
  const admin = await verifyAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const parsed = adminPremiumQueryParamsSchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  if (!parsed.success)
    return NextResponse.json({ error: "INVALID_FILTERS" }, { status: 400 });
  try {
    return NextResponse.json(
      adminPremiumReportResponseSchema.parse(
        await getAdminPremiumReport(parsed.data),
      ),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof PremiumAdministrationError)
      return NextResponse.json({ error: "INVALID_FILTERS" }, { status: 400 });
    return NextResponse.json({ error: "REPORT_UNAVAILABLE" }, { status: 500 });
  }
}
