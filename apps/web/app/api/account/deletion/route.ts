import { NextRequest, NextResponse } from "next/server";
import { accountDeletionRequestBodySchema } from "@meadtools/api-contract";

import {
  AccountDeletionError,
  getDeletionSummary,
  requestAccountDeletion
} from "@/lib/account-deletion/service";
import { verifyUser } from "@/lib/userAccessFunctions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUS = { protected: 403, cooldown: 429, "not-found": 404, link: 400, billing: 409 } as const;

function errorResponse(error: unknown) {
  if (error instanceof AccountDeletionError) {
    return NextResponse.json({ error: error.message }, { status: STATUS[error.code] });
  }
  console.error("Account deletion request failed:", error);
  return NextResponse.json({ error: "Couldn't send the confirmation email" }, { status: 500 });
}

/**
 * Account deletion summary
 * @description What deleting the signed-in account removes or ends: Premium time, a Stripe subscription that will be canceled, chat credits, a Ko-fi link and public recipes.
 * @response 200:AccountDeletionSummaryResponse
 * @responseSet none
 * @add 401:AccountDeletionErrorResponse
 * @add 404:AccountDeletionErrorResponse
 * @auth BearerAuth
 * @tag Account
 * @openapi
 */
export async function GET(request: NextRequest) {
  const userId = await verifyUser(request);
  if (typeof userId !== "number") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await getDeletionSummary(userId));
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Request account deletion
 * @description Emails the signed-in account a one-time link that confirms deletion. Nothing is deleted until the link's page is confirmed. The link works once and expires in 30 minutes.
 * @body AccountDeletionRequestBody
 * @response 202:AccountDeletionRequestResponse
 * @responseSet none
 * @add 400:AccountDeletionErrorResponse
 * @add 401:AccountDeletionErrorResponse
 * @add 403:AccountDeletionErrorResponse
 * @add 429:AccountDeletionErrorResponse
 * @add 500:AccountDeletionErrorResponse
 * @auth BearerAuth
 * @tag Account
 * @openapi
 */
export async function POST(request: NextRequest) {
  const userId = await verifyUser(request);
  if (typeof userId !== "number") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = accountDeletionRequestBodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    const result = await requestAccountDeletion({ userId, keepPublicRecipes: parsed.data.keepPublicRecipes === true });
    return NextResponse.json(result, { status: 202 });
  } catch (error) {
    return errorResponse(error);
  }
}
