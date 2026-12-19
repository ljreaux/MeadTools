import "server-only";

import prisma from "@/lib/prisma";
import { appleClientConfigFromEnv, revokeAppleRefreshToken } from "@/lib/auth/apple-client";
import { getAllowedAppleAudiences } from "@/lib/auth/apple-token";
import { decryptToken, parseTokenEncryptionKey } from "@/lib/auth/token-crypto";
import { getStripeClient, stripeErrorLogDetails } from "@/lib/billing/stripe";
import { getCreditBalance } from "@/lib/db/credit-accounting";
import { escapeHtml, sendEmail } from "@/lib/db/emailHelpers";

import { purgeAccountData } from "./purge";
import {
  createDeletionToken,
  DELETION_LINK_COOLDOWN_MS,
  DELETION_LINK_TTL_MS,
  deletionLinkProblem,
  isProtectedAccount,
  passwordFingerprint,
  sha256Hex
} from "./tokens";

export class AccountDeletionError extends Error {
  constructor(readonly code: "protected" | "cooldown" | "link" | "billing" | "not-found", message: string) {
    super(message);
    this.name = "AccountDeletionError";
  }
}

const OPEN_SUBSCRIPTION = { notIn: ["canceled", "incomplete_expired"] };

/** What the person loses, shown before they ask for the link. */
export async function getDeletionSummary(userId: number) {
  const user = await prisma.users.findUnique({ where: { id: userId } });
  if (!user || !user.active || user.deleted_at) throw new AccountDeletionError("not-found", "Account not found");

  const [subscription, kofiLink, publicRecipeCount, membership, credits] = await Promise.all([
    prisma.premium_stripe_subscriptions.findFirst({ where: { user_id: userId, status: OPEN_SUBSCRIPTION } }),
    prisma.premium_kofi_links.findUnique({ where: { user_id: userId } }),
    prisma.recipes.count({ where: { user_id: userId, private: false } }),
    prisma.premium_memberships.findFirst({
      where: { user_id: userId, revoked_at: null, paid_through: { gt: new Date() } },
      orderBy: { paid_through: "desc" }
    }),
    getCreditBalance(userId)
  ]);

  return {
    email: user.email,
    canDelete: !isProtectedAccount(user),
    premiumPaidThrough: membership?.paid_through.toISOString() ?? null,
    hasStripeSubscription: Boolean(subscription),
    hasKofiLink: Boolean(kofiLink),
    creditBalance: credits.availableCredits,
    publicRecipeCount
  };
}

/** Emails a one-time confirmation link; nothing is deleted yet. */
export async function requestAccountDeletion(options: { userId: number; keepPublicRecipes: boolean; now?: Date }) {
  const now = options.now ?? new Date();
  const user = await prisma.users.findUnique({ where: { id: options.userId } });
  if (!user || !user.active || user.deleted_at) throw new AccountDeletionError("not-found", "Account not found");
  if (isProtectedAccount(user)) {
    throw new AccountDeletionError("protected", "Admin accounts can't be deleted here");
  }

  const recent = await prisma.account_deletion_requests.findFirst({
    where: { user_id: user.id, created_at: { gt: new Date(now.getTime() - DELETION_LINK_COOLDOWN_MS) } }
  });
  if (recent) throw new AccountDeletionError("cooldown", "Wait a minute before requesting another link");

  const { token, tokenHash } = createDeletionToken();
  const expiresAt = new Date(now.getTime() + DELETION_LINK_TTL_MS);
  // A new link replaces any earlier unused one.
  await prisma.$transaction([
    prisma.account_deletion_requests.updateMany({ where: { user_id: user.id, used_at: null }, data: { used_at: now } }),
    prisma.account_deletion_requests.create({
      data: {
        user_id: user.id,
        token_hash: tokenHash,
        keep_public_recipes: options.keepPublicRecipes,
        password_fingerprint: passwordFingerprint(user.password),
        expires_at: expiresAt
      }
    })
  ]);

  await sendDeletionLinkEmail(user.email, token);
  return { email: user.email, expiresAt: expiresAt.toISOString() };
}

/** The request behind a link, for the confirmation page. */
export async function findDeletionRequest(token: string, now = new Date()) {
  const request = await prisma.account_deletion_requests.findUnique({
    where: { token_hash: sha256Hex(token) },
    include: { user: true }
  });
  const problem = deletionLinkProblem(request, request?.user ?? null, now);
  if (problem || !request) return { problem: problem ?? ("invalid" as const), request: null };
  return { problem: null, request };
}

/**
 * Deletes the account behind a valid link. The link is claimed first so it
 * works once; if Stripe can't cancel the subscription it is released again so
 * the person can retry, and nothing is deleted while billing continues.
 */
export async function confirmAccountDeletion(token: string, now = new Date()) {
  const { request } = await findDeletionRequest(token, now);
  if (!request) throw new AccountDeletionError("link", "This link is invalid or has expired");
  const { user } = request;
  if (isProtectedAccount(user)) throw new AccountDeletionError("protected", "Admin accounts can't be deleted here");

  const claimed = await prisma.account_deletion_requests.updateMany({
    where: { id: request.id, used_at: null },
    data: { used_at: now }
  });
  if (claimed.count !== 1) throw new AccountDeletionError("link", "This link is invalid or has expired");

  try {
    await cancelStripeSubscription(user.id);
  } catch (error) {
    await prisma.account_deletion_requests.update({ where: { id: request.id }, data: { used_at: null } });
    throw error;
  }
  await revokeAppleSignIn(user.id);

  const result = await prisma.$transaction(
    (tx) => purgeAccountData(tx, { userId: user.id, email: user.email, keepPublicRecipes: request.keep_public_recipes, now }),
    { timeout: 60_000, maxWait: 10_000 }
  );

  await sendAccountDeletedEmail(user.email).catch((error) => {
    console.error("Account deleted, but the confirmation email failed:", error);
  });
  return result;
}

async function cancelStripeSubscription(userId: number) {
  const subscription = await prisma.premium_stripe_subscriptions.findFirst({
    where: { user_id: userId, status: OPEN_SUBSCRIPTION }
  });
  if (!subscription) return;

  const stripe = getStripeClient();
  if (!stripe) throw new AccountDeletionError("billing", "Billing is not configured");
  try {
    await stripe.subscriptions.cancel(subscription.subscription_id, { prorate: false, invoice_now: false });
  } catch (error) {
    // Already canceled at Stripe counts as done.
    if (!(error instanceof Error && "code" in error && error.code === "resource_missing")) {
      console.error("Stripe cancel failed during account deletion:", stripeErrorLogDetails(error));
      throw new AccountDeletionError("billing", "Couldn't cancel the Premium subscription");
    }
  }
  await prisma.premium_stripe_subscriptions.update({
    where: { user_id: userId },
    data: { status: "canceled", cancel_at_period_end: false }
  });
}

/**
 * Revokes the stored Apple refresh token. A failure is logged and doesn't
 * block deletion: the person asked for their data to go, and the Apple link
 * is removed either way.
 */
async function revokeAppleSignIn(userId: number) {
  const link = await prisma.apple_accounts.findUnique({ where: { user_id: userId } });
  if (!link?.refresh_token_encrypted) return;
  const config = appleClientConfigFromEnv();
  const key = parseTokenEncryptionKey(process.env.THIRD_PARTY_TOKEN_ENCRYPTION_KEY);
  if (!config || !key) {
    console.error("Apple revoke skipped during account deletion: Apple key or encryption key missing");
    return;
  }
  try {
    await revokeAppleRefreshToken({
      refreshToken: decryptToken(link.refresh_token_encrypted, key),
      clientId: getAllowedAppleAudiences()[0],
      config
    });
  } catch (error) {
    console.error("Apple revoke failed during account deletion:", error);
  }
}

function deletionLinkUrl(token: string) {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL;
  if (!baseUrl) throw new Error("NEXT_PUBLIC_BASE_URL is not configured");
  return `${baseUrl.replace(/\/+$/, "")}/account-deletion/confirm?token=${encodeURIComponent(token)}`;
}

async function sendDeletionLinkEmail(email: string, token: string) {
  const url = deletionLinkUrl(token);
  const safeUrl = escapeHtml(url);
  await sendEmail({
    to: email,
    fromName: "MeadTools",
    subject: "Confirm deleting your MeadTools account",
    text: [
      "You asked to delete your MeadTools account.",
      `Open this link to review and confirm: ${url}`,
      "The link works once and expires in 30 minutes. Deletion is permanent.",
      "If you didn't ask for this, ignore this email and change your password."
    ].join("\n\n"),
    html: `
      <p>You asked to delete your MeadTools account.</p>
      <p><a href="${safeUrl}">Review and confirm deletion</a></p>
      <p>The link works once and expires in 30 minutes. Deletion is permanent.</p>
      <p>If you didn't ask for this, ignore this email and change your password.</p>
    `
  });
}

async function sendAccountDeletedEmail(email: string) {
  await sendEmail({
    to: email,
    fromName: "MeadTools",
    subject: "Your MeadTools account was deleted",
    text: "Your MeadTools account and its data have been deleted. Thanks for brewing with MeadTools.",
    html: "<p>Your MeadTools account and its data have been deleted.</p><p>Thanks for brewing with MeadTools.</p>"
  });
}
