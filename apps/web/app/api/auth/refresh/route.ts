import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { getUserByEmail } from "@/lib/db/users";
import { issueSessionTokens, refreshTokenBelongsToUser } from "@/lib/auth/refresh-token";

const { REFRESH_TOKEN_SECRET = "" } = process.env;

/**
 * Refresh access token
 * @description Exchanges a valid refresh token for a new access token and a new refresh token.
 * @body RefreshTokenRequestBody
 * @response 200:RefreshTokenSuccessResponse
 * @responseSet none
 * @add 400:RefreshTokenValidationErrorResponse
 * @add 401:RefreshTokenInvalidEmailErrorResponse
 * @add 500:RefreshTokenFailureErrorResponse
 * @tag Authentication
 * @openapi
 */
export async function POST(req: NextRequest) {
  const { email, refreshToken } = await req.json();

  if (!email || !refreshToken) {
    return NextResponse.json(
      { error: "Email and refreshToken are required" },
      { status: 400 }
    );
  }

  try {
    const user = await getUserByEmail(email);
    if (!user) {
      return NextResponse.json({ error: "Invalid email" }, { status: 401 });
    }

    // If token verification fails, return 500 instead of 401
    try {
      const payload = jwt.verify(refreshToken, REFRESH_TOKEN_SECRET);

      if (!refreshTokenBelongsToUser(payload, user.id)) {
        throw new Error("Refresh token does not belong to this user");
      }
    } catch (error) {
      console.error("Error verifying token:", error);
      return NextResponse.json(
        { error: "Invalid refresh token" },
        { status: 500 }
      );
    }

    // A new refresh token each time keeps an account that is in use signed in.
    return NextResponse.json(issueSessionTokens(user.id));
  } catch {
    return NextResponse.json(
      { error: "Failed to refresh token" },
      { status: 500 }
    );
  }
}
