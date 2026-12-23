import { z } from "zod";

/** What the consent page shows, from `GET /oauth/authorize` asked for JSON. */
export const oauthConsentResponseSchema = z.object({
  clientName: z.string(),
  /** Whether the client asked to read the account's recipes and brews. */
  accountRead: z.boolean(),
  redirectHost: z.string(),
  redirectUri: z.string(),
  /** Sent back unchanged as `authorization_request` with the decision. */
  signedRequest: z.string(),
});

/** Where to send the browser after a decision, from `POST /oauth/authorize`. */
export const oauthDecisionResponseSchema = z.object({ redirectUrl: z.string() });
