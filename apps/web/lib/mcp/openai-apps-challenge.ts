// The token is public by design (the portal fetches it anonymously), so this
// helper needs no server-only guard.
// Portal tokens are short opaque strings; refuse anything that is not.
const TOKEN_PATTERN = /^[A-Za-z0-9._~+/=-]{1,512}$/;

/**
 * OpenAI's plugin publishing portal verifies domain ownership by fetching
 * /.well-known/openai-apps-challenge and comparing the plain-text body with the
 * token it issued. The token comes from Production configuration so it can be
 * set without a code change; with no valid token configured the route is 404.
 */
export function getOpenAiAppsChallenge(
  token = process.env.OPENAI_APPS_CHALLENGE,
) {
  const value = token?.trim();
  if (!value || !TOKEN_PATTERN.test(value)) {
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return new Response(value, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
