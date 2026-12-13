import "server-only";

import Stripe from "stripe";

let stripeClient: Stripe | undefined;

/** Returns no client until a server-only Stripe key is configured. */
export function getStripeClient(): Stripe | null {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) return null;

  stripeClient ??= new Stripe(secretKey, {
    apiVersion: "2026-07-29.dahlia",
    typescript: true,
  });
  return stripeClient;
}

/** The webhook secret is intentionally never read by browser code. */
export function getStripeWebhookSecret(): string | null {
  return process.env.STRIPE_WEBHOOK_SECRET || null;
}

/** Allowlisted diagnostics only: Stripe messages/raw errors can include credentials or payment data. */
export function stripeErrorLogDetails(error: unknown): {
  type: string;
  code?: string;
  statusCode?: number;
  requestId?: string;
} {
  if (!(error instanceof Stripe.errors.StripeError)) {
    return { type: error instanceof Error ? "Error" : "UnknownError" };
  }
  const details: ReturnType<typeof stripeErrorLogDetails> = {
    type: typeof error.type === "string" && /^Stripe[A-Za-z]{1,64}Error$/.test(error.type)
      ? error.type : "StripeError",
  };
  if (typeof error.code === "string" && /^[a-z][a-z0-9_]{0,95}$/.test(error.code) &&
      !/(?:[spr]k_(?:live|test)_|whsec_)/.test(error.code)) {
    details.code = error.code;
  }
  if (typeof error.statusCode === "number" && Number.isInteger(error.statusCode) &&
      error.statusCode >= 400 && error.statusCode <= 599) {
    details.statusCode = error.statusCode;
  }
  if (typeof error.requestId === "string" && /^req_[A-Za-z0-9]{1,128}$/.test(error.requestId)) {
    details.requestId = error.requestId;
  }
  return details;
}

/** A server-derived Dashboard URL avoids exposing or duplicating Stripe mode in the client. */
export function stripeDashboardRecordUrl(
  kind: "disputes" | "customers" | "subscriptions",
  id: string,
): string {
  const testMode = /^(?:sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY ?? "");
  const path = `${kind}/${encodeURIComponent(id)}`;
  return `https://dashboard.stripe.com/${testMode ? "test/" : ""}${path}`;
}

export function stripeDashboardDisputeUrl(disputeId: string): string {
  return stripeDashboardRecordUrl("disputes", disputeId);
}
