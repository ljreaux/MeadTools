import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { appleSignInRequestBodySchema } from "@meadtools/api-contract";

import prisma from "@/lib/prisma";
import { findOrCreateAppleUser } from "@/lib/auth/apple-account";
import {
  appleClientConfigFromEnv,
  exchangeAppleAuthorizationCode
} from "@/lib/auth/apple-client";
import {
  createAppleKeyLookup,
  getAllowedAppleAudiences,
  verifyAppleIdentityToken,
  type AppleTokenProfile
} from "@/lib/auth/apple-token";
import { encryptToken, parseTokenEncryptionKey } from "@/lib/auth/token-crypto";

const { ACCESS_TOKEN_SECRET = "", REFRESH_TOKEN_SECRET = "" } = process.env;
const appleKeys = createAppleKeyLookup();

/**
 * Sign in with Apple
 * @description Verifies an Apple identity token from the iOS app and returns MeadTools tokens. An account is matched by its Apple ID, then by verified email; a missing account is created only when createAccount is true.
 * @body AppleSignInRequestBody
 * @response 200:AppleSignInSuccessResponse
 * @responseSet none
 * @add 400:AppleSignInValidationErrorResponse
 * @add 401:AppleSignInUnauthorizedErrorResponse
 * @add 404:AppleSignInNotFoundErrorResponse
 * @add 409:AppleSignInConflictErrorResponse
 * @add 500:AppleSignInFailureErrorResponse
 * @tag Authentication
 * @openapi
 */
export async function POST(req: NextRequest) {
  try {
    const parsed = appleSignInRequestBodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    const { identityToken, authorizationCode, nonce, createAccount } = parsed.data;

    let profile: AppleTokenProfile;
    try {
      profile = await verifyAppleIdentityToken({
        token: identityToken,
        rawNonce: nonce,
        audiences: getAllowedAppleAudiences(),
        getKey: appleKeys
      });
    } catch (error) {
      console.error("Apple token verification error:", error);
      return NextResponse.json({ error: "Invalid Apple token" }, { status: 401 });
    }

    const result = await findOrCreateAppleUser(profile, createAccount === true, {
      findByAppleSub: async (sub) =>
        (await prisma.apple_accounts.findUnique({ where: { apple_sub: sub }, include: { user: true } }))?.user ?? null,
      findByEmail: (email) => prisma.users.findUnique({ where: { email } }),
      findAppleSubForUser: async (userId) =>
        (await prisma.apple_accounts.findUnique({ where: { user_id: userId } }))?.apple_sub ?? null,
      createWithApple: (data, sub) =>
        prisma.users.create({ data: { ...data, apple_account: { create: { apple_sub: sub } } } }),
      link: async (userId, sub) => {
        await prisma.apple_accounts.create({ data: { user_id: userId, apple_sub: sub } });
      }
    });

    switch (result.kind) {
      case "no-email":
        return NextResponse.json({ error: "Apple did not share an email address" }, { status: 400 });
      case "not-found":
        return NextResponse.json({ error: "User not found", email: result.email }, { status: 404 });
      case "linked-elsewhere":
        return NextResponse.json({ error: "Account is linked to another Apple ID" }, { status: 409 });
    }

    const { user } = result;
    if (authorizationCode) await storeAppleRefreshToken(user.id, authorizationCode, profile.audience);

    const accessToken = jwt.sign({ id: user.id }, ACCESS_TOKEN_SECRET, { expiresIn: "1w" });
    const refreshToken = jwt.sign({ id: user.id }, REFRESH_TOKEN_SECRET, { expiresIn: "2w" });

    return NextResponse.json({
      token: accessToken,
      accessToken,
      refreshToken,
      user: { id: user.id, email: user.email, role: user.role || "user" }
    });
  } catch (error) {
    console.error("Apple sign-in error:", error);
    return NextResponse.json({ error: "Authentication failed" }, { status: 500 });
  }
}

/**
 * Keeps the newest Apple refresh token so account deletion can revoke it.
 * Sign-in still succeeds when this fails; the next sign-in tries again.
 */
async function storeAppleRefreshToken(userId: number, code: string, clientId: string) {
  const config = appleClientConfigFromEnv();
  const key = parseTokenEncryptionKey(process.env.THIRD_PARTY_TOKEN_ENCRYPTION_KEY);
  if (!config || !key) {
    console.error("Apple token exchange skipped: Apple key or token encryption key is not configured");
    return;
  }
  try {
    const refreshToken = await exchangeAppleAuthorizationCode({
      code,
      clientId,
      config
    });
    await prisma.apple_accounts.update({
      where: { user_id: userId },
      data: { refresh_token_encrypted: encryptToken(refreshToken, key) }
    });
  } catch (error) {
    console.error("Apple token exchange failed:", error);
  }
}
