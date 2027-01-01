import jwt from "jsonwebtoken";

const ACCESS_TOKEN_LIFETIME = "1w";
/** Each refresh issues a new one, so only an account unused this long has to sign in again. */
const REFRESH_TOKEN_LIFETIME = "90d";

/** The access and refresh tokens for a signed-in user. */
export function issueSessionTokens(userId: number) {
  const { ACCESS_TOKEN_SECRET = "", REFRESH_TOKEN_SECRET = "" } = process.env;
  return {
    accessToken: jwt.sign({ id: userId }, ACCESS_TOKEN_SECRET, {
      expiresIn: ACCESS_TOKEN_LIFETIME
    }),
    refreshToken: jwt.sign({ id: userId }, REFRESH_TOKEN_SECRET, {
      expiresIn: REFRESH_TOKEN_LIFETIME
    })
  };
}

export function refreshTokenBelongsToUser(
  payload: string | object,
  userId: number
) {
  return (
    typeof payload !== "string" &&
    "id" in payload &&
    payload.id === userId
  );
}
