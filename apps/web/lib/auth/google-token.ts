import { isAllowedGoogleAudience } from "./google-audience";

type GoogleTokenClaims = {
  email?: string;
  email_verified?: boolean;
  sub?: string;
  picture?: string;
};

type GoogleTokenClient = {
  getTokenInfo(token: string): Promise<GoogleTokenClaims & { aud: string }>;
  verifyIdToken(options: {
    audience: string[];
    idToken: string;
  }): Promise<{
    getPayload(): GoogleTokenClaims | undefined;
  }>;
};

/** The verified Google identity behind a token: email, account id and picture. */
export type GoogleTokenProfile = {
  email: string;
  googleId?: string;
  picture?: string;
};

export async function verifyGoogleTokenProfile({
  allowedAudiences,
  client,
  token
}: {
  allowedAudiences: string[];
  client: GoogleTokenClient;
  token: string;
}): Promise<GoogleTokenProfile | null> {
  if (allowedAudiences.length === 0) {
    throw new Error("No Google OAuth client IDs are configured");
  }

  let claims: GoogleTokenClaims | undefined;
  if (token.startsWith("ya29.")) {
    const tokenInfo = await client.getTokenInfo(token);
    if (!isAllowedGoogleAudience(tokenInfo.aud, allowedAudiences)) {
      return null;
    }
    claims = tokenInfo;
  } else {
    const ticket = await client.verifyIdToken({
      idToken: token,
      audience: allowedAudiences
    });
    claims = ticket.getPayload();
  }

  if (!claims?.email || claims.email_verified === false) {
    return null;
  }

  return {
    email: claims.email,
    googleId: claims.sub || undefined,
    picture: claims.picture || undefined
  };
}

export async function verifyGoogleTokenEmail(
  options: Parameters<typeof verifyGoogleTokenProfile>[0]
) {
  return (await verifyGoogleTokenProfile(options))?.email ?? null;
}
