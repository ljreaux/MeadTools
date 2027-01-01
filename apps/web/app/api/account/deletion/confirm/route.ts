import { NextRequest, NextResponse } from "next/server";
import { accountDeletionConfirmBodySchema } from "@meadtools/api-contract";

import { AccountDeletionError, confirmAccountDeletion } from "@/lib/account-deletion/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUS = { link: 400, protected: 403, billing: 409, cooldown: 429, "not-found": 400 } as const;

/**
 * Confirm account deletion
 * @description Deletes the account behind an emailed deletion link. The link's token is the credential, so no sign-in is needed. Deletion is immediate and permanent; an open Stripe subscription is canceled first.
 * @body AccountDeletionConfirmBody
 * @response 200:AccountDeletionConfirmResponse
 * @responseSet none
 * @add 400:AccountDeletionConfirmErrorResponse
 * @add 403:AccountDeletionConfirmErrorResponse
 * @add 409:AccountDeletionConfirmErrorResponse
 * @add 500:AccountDeletionConfirmErrorResponse
 * @tag Account
 * @openapi
 */
export async function POST(request: NextRequest) {
  const parsed = accountDeletionConfirmBodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    await confirmAccountDeletion(parsed.data.token);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    if (error instanceof AccountDeletionError) {
      const message = error.code === "not-found" ? "This link is invalid or has expired" : error.message;
      return NextResponse.json({ error: message }, { status: STATUS[error.code] });
    }
    console.error("Account deletion failed:", error);
    return NextResponse.json({ error: "Account deletion failed" }, { status: 500 });
  }
}
