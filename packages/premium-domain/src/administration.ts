import { resolvePremiumAccess, type PremiumMembership } from "./index";

export type PremiumAdminAccount = {
  id: number;
  active: boolean;
  paymentRestricted: boolean;
  memberships: readonly PremiumMembership[];
  cancelAtRenewal: boolean;
  subscriptionStatus: string | null;
  interval: string | null;
  grandfathered: boolean;
  overdueAllowances: number;
  openRecoveries: number;
};

export const PREMIUM_ADMIN_FILTERS = [
  "all",
  "current",
  "effective",
  "blocked",
  "expired",
  "revoked",
  "expiring",
  "canceling",
  "attention",
] as const;

/** Snapshot flags intentionally overlap; account totals never sum source rows. */
export function projectPremiumAdministration(
  account: PremiumAdminAccount,
  now: Date,
  enabled: boolean,
) {
  const access = resolvePremiumAccess(account.memberships, now);
  const current = access.entitled;
  const effective =
    current && account.active && !account.paymentRestricted && enabled;
  const expiring =
    current && access.paidThrough! <= new Date(now.getTime() + 30 * 86400_000);
  const expired =
    !current &&
    account.memberships.some((m) => !m.revokedAt && m.paidThrough <= now);
  const revoked =
    !current && account.memberships.some((m) => m.revokedAt !== null);
  const attention =
    account.paymentRestricted ||
    account.overdueAllowances > 0 ||
    account.openRecoveries > 0 ||
    [
      "past_due",
      "unpaid",
      "incomplete",
      "incomplete_expired",
      "paused",
    ].includes(account.subscriptionStatus ?? "");
  return {
    current,
    effective,
    blocked: current && !effective,
    expired,
    revoked,
    expiring,
    canceling:
      account.cancelAtRenewal &&
      account.subscriptionStatus !== "canceled" &&
      resolvePremiumAccess(
        account.memberships.filter((m) => m.source === "stripe"),
        now,
      ).entitled,
    attention,
    paidThrough: access.paidThrough?.toISOString() ?? null,
  };
}

export function summarizePremiumAdministration(
  accounts: readonly PremiumAdminAccount[],
  now: Date,
  enabled: boolean,
) {
  const counts = {
    current: 0,
    effective: 0,
    blocked: 0,
    expired: 0,
    revoked: 0,
    expiring: 0,
    canceling: 0,
    attention: 0,
  };
  const sources = {
    stripe: 0,
    kofi: 0,
    manual: 0,
    monthly: 0,
    annual: 0,
    unknownInterval: 0,
    grandfathered: 0,
  };
  const seen = new Set<number>();
  for (const account of accounts) {
    if (seen.has(account.id))
      throw new Error("Duplicate Premium account in report.");
    seen.add(account.id);
    const flags = projectPremiumAdministration(account, now, enabled);
    for (const key of Object.keys(counts) as (keyof typeof counts)[])
      if (flags[key]) counts[key]++;
    for (const source of ["stripe", "kofi", "manual"] as const) {
      if (
        !resolvePremiumAccess(
          account.memberships.filter((m) => m.source === source),
          now,
        ).entitled
      )
        continue;
      sources[source]++;
      if (source === "kofi" && account.grandfathered) sources.grandfathered++;
      if (source === "stripe") {
        if (account.interval === "month") sources.monthly++;
        else if (account.interval === "year") sources.annual++;
        else sources.unknownInterval++;
      }
    }
  }
  return { ...counts, sources };
}

export class PremiumAdministrationError extends Error {
  constructor(
    public code: "STALE_MEMBERSHIP" | "INVALID_CHANGE" | "USER_NOT_FOUND",
  ) {
    super(code);
  }
}

/** Manual changes never write provider memberships or grant included credits. */
export function planManualPremiumChange(
  current: {
    paidThrough: Date;
    revokedAt: Date | null;
    updatedAt: Date;
  } | null,
  request: {
    action: "grant" | "extend" | "revoke";
    paidThrough?: string;
    expectedUpdatedAt: string | null;
  },
  now: Date,
) {
  if (
    (current?.updatedAt.toISOString() ?? null) !== request.expectedUpdatedAt
  ) {
    throw new PremiumAdministrationError("STALE_MEMBERSHIP");
  }
  const active =
    current !== null && !current.revokedAt && current.paidThrough > now;
  if (request.action === "revoke") {
    if (!active) throw new PremiumAdministrationError("INVALID_CHANGE");
    return { paidThrough: current.paidThrough, revokedAt: now };
  }
  const paidThrough = new Date(request.paidThrough ?? "");
  if (
    !Number.isFinite(paidThrough.getTime()) ||
    paidThrough <= now ||
    (request.action === "grant" && active) ||
    (request.action === "extend" &&
      (!active || paidThrough <= current!.paidThrough))
  ) {
    throw new PremiumAdministrationError("INVALID_CHANGE");
  }
  return { paidThrough, revokedAt: null };
}
