import { z } from "zod";

/** What deleting the account removes or ends, shown before the link is sent. */
export const accountDeletionSummaryResponseSchema = z.object({
  email: z.string(),
  /** False for admin accounts, which must be demoted first. */
  canDelete: z.boolean(),
  premiumPaidThrough: z.string().nullable(),
  hasStripeSubscription: z.boolean(),
  hasKofiLink: z.boolean(),
  creditBalance: z.number(),
  publicRecipeCount: z.number().int()
});
export const accountDeletionRequestBodySchema = z.object({
  /** Keep public recipes, without a username; deleting them is the default. */
  keepPublicRecipes: z.boolean().optional()
});
export const accountDeletionRequestResponseSchema = z.object({
  email: z.string(),
  expiresAt: z.string()
});
export const accountDeletionErrorResponseSchema = z.object({
  error: z.enum([
    "Unauthorized",
    "Account not found",
    "Admin accounts can't be deleted here",
    "Wait a minute before requesting another link",
    "Couldn't send the confirmation email",
    "Invalid request"
  ])
});
export const accountDeletionConfirmBodySchema = z.object({
  token: z.string().min(20).max(200)
});
export const accountDeletionConfirmResponseSchema = z.object({
  deleted: z.literal(true)
});
export const accountDeletionConfirmErrorResponseSchema = z.object({
  error: z.enum([
    "Invalid request",
    "This link is invalid or has expired",
    "Admin accounts can't be deleted here",
    "Couldn't cancel the Premium subscription",
    "Account deletion failed"
  ])
});
