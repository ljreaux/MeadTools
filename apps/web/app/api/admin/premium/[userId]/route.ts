import { NextRequest, NextResponse } from "next/server";
import {
  adminPremiumDetailResponseSchema,
  adminPremiumManualRequestBodySchema,
  adminPremiumManualResponseSchema,
} from "@meadtools/api-contract/admin";
import { PremiumAdministrationError } from "@meadtools/premium-domain";
import { verifyAdmin } from "@/lib/userAccessFunctions";
import {
  changeManualPremium,
  getAdminPremiumDetail,
} from "@/lib/db/admin-premium";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ userId: string }> };
function failure(error: unknown) {
  if (error instanceof PremiumAdministrationError)
    return NextResponse.json(
      { error: error.code },
      {
        status:
          error.code === "USER_NOT_FOUND"
            ? 404
            : error.code === "STALE_MEMBERSHIP"
              ? 409
              : 400,
      },
    );
  return NextResponse.json({ error: "PREMIUM_UNAVAILABLE" }, { status: 500 });
}
async function target(context: Context) {
  const { userId } = await context.params;
  const id = Number(userId);
  return /^\d+$/.test(userId) && Number.isSafeInteger(id) && id > 0 ? id : null;
}
/** Staff-only membership and retained payment history. @ignore */
export async function GET(request: NextRequest, context: Context) {
  const admin = await verifyAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const userId = await target(context);
  if (!userId)
    return NextResponse.json({ error: "INVALID_USER" }, { status: 400 });
  try {
    return NextResponse.json(
      adminPremiumDetailResponseSchema.parse(
        await getAdminPremiumDetail(userId),
      ),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
/** Confirmed, audited manual changes; provider subscriptions and credits stay independent. @ignore */
export async function POST(request: NextRequest, context: Context) {
  const admin = await verifyAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const userId = await target(context);
  const parsed = adminPremiumManualRequestBodySchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!userId || !parsed.success)
    return NextResponse.json({ error: "INVALID_CHANGE" }, { status: 400 });
  try {
    return NextResponse.json(
      adminPremiumManualResponseSchema.parse(
        await changeManualPremium(userId, admin, parsed.data),
      ),
    );
  } catch (error) {
    return failure(error);
  }
}
