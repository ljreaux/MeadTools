import "server-only";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import {
  projectPremiumAdministration,
  summarizePremiumAdministration,
  planManualPremiumChange,
  PremiumAdministrationError,
  type PremiumMembership,
} from "@meadtools/premium-domain";
import {
  adminPremiumQueryParamsSchema,
  adminPremiumManualRequestBodySchema,
} from "@meadtools/api-contract/admin";
import prisma from "@/lib/prisma";
import { stripeDashboardRecordUrl } from "@/lib/billing/stripe";

const membershipSelect = {
  source: true,
  paid_through: true,
  revoked_at: true,
  updated_at: true,
  created_at: true,
} as const;
const isSource = (source: string): source is PremiumMembership["source"] =>
  ["stripe", "kofi", "manual"].includes(source);
const userSelect = {
  id: true,
  email: true,
  public_username: true,
  active: true,
  premium_memberships: { select: membershipSelect },
  credit_account: { select: { payment_restricted_at: true } },
  credit_checkout_sessions: {
    select: {
      _count: {
        select: {
          payment_recoveries: { where: { status: "review_required" } },
        },
      },
    },
  },
  kofi_link: { select: { grandfathered: true } },
  premium_stripe_subscription: {
    select: {
      customer_id: true,
      subscription_id: true,
      status: true,
      cancel_at_period_end: true,
      scheduled_interval: true,
    },
  },
} satisfies Prisma.usersSelect;
type User = Prisma.usersGetPayload<{ select: typeof userSelect }>;

function project(
  user: User,
  invoices: {
    subscription_id: string;
    billing_interval: string;
    _count: { allowances: number; payment_recoveries: number };
  }[],
  now: Date,
) {
  const sub = user.premium_stripe_subscription;
  const account = {
    id: user.id,
    active: user.active,
    paymentRestricted: Boolean(user.credit_account?.payment_restricted_at),
    memberships: user.premium_memberships
      .filter((m) => isSource(m.source))
      .map((m) => ({
        source: m.source as PremiumMembership["source"],
        paidThrough: m.paid_through,
        revokedAt: m.revoked_at,
        updatedAt: m.updated_at,
      })),
    interval:
      invoices.find((i) => i.subscription_id === sub?.subscription_id)
        ?.billing_interval ?? null,
    subscriptionStatus: sub?.status ?? null,
    cancelAtRenewal: sub?.cancel_at_period_end ?? false,
    grandfathered: user.kofi_link?.grandfathered ?? false,
    overdueAllowances: invoices.reduce((n, i) => n + i._count.allowances, 0),
    openRecoveries:
      invoices.reduce((n, i) => n + i._count.payment_recoveries, 0) +
      user.credit_checkout_sessions.reduce(
        (n, c) => n + c._count.payment_recoveries,
        0,
      ),
  };
  return {
    account,
    member: {
      ...account,
      email: user.email,
      name: user.public_username,
      memberships: account.memberships.map((m) => ({
        source: m.source,
        paidThrough: m.paidThrough.toISOString(),
        revokedAt: m.revokedAt?.toISOString() ?? null,
        updatedAt: m.updatedAt.toISOString(),
      })),
      ...projectPremiumAdministration(
        account,
        now,
        process.env.PREMIUM_ACCESS_ENABLED === "true",
      ),
      scheduledInterval: sub?.scheduled_interval ?? null,
      customerUrl: sub
        ? stripeDashboardRecordUrl("customers", sub.customer_id)
        : null,
      subscriptionUrl: sub
        ? stripeDashboardRecordUrl("subscriptions", sub.subscription_id)
        : null,
    },
  };
}

// Due deliveries are actionable only when the schedule has not been stopped.
function invoiceSelection(now: Date) {
  return {
    invoice_id: true,
    user_id: true,
    subscription_id: true,
    billing_interval: true,
    paid_at: true,
    paid_through: true,
    amount_paid_cents: true,
    refunded_amount_cents: true,
    granted_credits: true,
    allowances_stopped_at: true,
    _count: {
      select: {
        payment_recoveries: { where: { status: "review_required" } },
        allowances: {
          where: {
            granted_at: null,
            due_at: { lte: now },
            invoice: { allowances_stopped_at: null },
          },
        },
      },
    },
  } satisfies Prisma.premium_stripe_invoicesSelect;
}

export async function getAdminPremiumReport(
  filters: z.infer<typeof adminPremiumQueryParamsSchema>,
  now = new Date(),
) {
  const from = new Date(
    filters.from ?? new Date(now.getTime() - 30 * 86400_000),
  );
  const to = new Date(filters.to ?? now);
  if (from >= to) throw new PremiumAdministrationError("INVALID_CHANGE");
  // One consistent read: summary and filtered rows use exactly the same snapshot.
  return prisma.$transaction(
    async (tx) => {
      const users = await tx.users.findMany({
        where: {
          OR: [
            { premium_memberships: { some: {} } },
            { premium_stripe_subscription: { isNot: null } },
          ],
        },
        select: userSelect,
        orderBy: { id: "asc" },
      });
      const invoices = await tx.premium_stripe_invoices.findMany({
        select: invoiceSelection(now),
        orderBy: [{ paid_at: "desc" }, { invoice_id: "desc" }],
      });
      const grouped = new Map<number, typeof invoices>();
      for (const invoice of invoices) {
        const list = grouped.get(invoice.user_id) ?? [];
        list.push(invoice);
        grouped.set(invoice.user_id, list);
      }
      const projected = users.map((user) =>
        project(user, grouped.get(user.id) ?? [], now),
      );
      const search = filters.query.trim().toLowerCase();
      const members = projected
        .map((p) => p.member)
        .filter(
          (m) =>
            (!search ||
              m.email.toLowerCase().includes(search) ||
              m.name?.toLowerCase().includes(search) ||
              String(m.id) === search) &&
            (!filters.grandfathered || m.grandfathered) &&
            (filters.source === "all" ||
              m.memberships.some(
                (s) =>
                  s.source === filters.source &&
                  (filters.status !== "current" ||
                    (!s.revokedAt && new Date(s.paidThrough) > now)),
              )) &&
            (filters.interval === "all" ||
              (filters.interval === "unknown"
                ? m.interval === null
                : m.interval === filters.interval)) &&
            (filters.status === "all" || m[filters.status]),
        );
      const receipts = invoices.filter(
        (i) => i.paid_at >= from && i.paid_at < to,
      );
      const kofi = await tx.premium_kofi_payments.findMany({
        where: { paid_at: { gte: from, lt: to } },
        select: { currency: true, amount_cents: true },
      });
      const payments: {
        source: "stripe" | "kofi";
        currency: string;
        collectedCents: number;
        cumulativeRefundsCents: number | null;
      }[] = [];
      if (receipts.length)
        payments.push({
          source: "stripe",
          currency: "USD",
          collectedCents: receipts.reduce((n, i) => n + i.amount_paid_cents, 0),
          cumulativeRefundsCents: receipts.reduce(
            (n, i) => n + i.refunded_amount_cents,
            0,
          ),
        });
      for (const receipt of kofi) {
        const currency = receipt.currency.toUpperCase();
        let total = payments.find(
          (p) => p.source === "kofi" && p.currency === currency,
        );
        if (!total) {
          total = {
            source: "kofi",
            currency,
            collectedCents: 0,
            cumulativeRefundsCents: null,
          };
          payments.push(total);
        }
        total.collectedCents += receipt.amount_cents;
      }
      const firstRecordedAccounts = users.filter((u) => {
        const first = u.premium_memberships
          .map((m) => m.created_at)
          .sort((a, b) => +a - +b)[0];
        return first && first >= from && first < to;
      }).length;
      const currentTermsEnding = users.filter((u) =>
        u.premium_memberships.some(
          (m) => !m.revoked_at && m.paid_through >= from && m.paid_through < to,
        ),
      ).length;
      const totalPages = Math.max(1, Math.ceil(members.length / 25));
      const page = Math.min(filters.page, totalPages);
      return {
        asOf: now.toISOString(),
        premiumEnabled: process.env.PREMIUM_ACCESS_ENABLED === "true",
        from: from.toISOString(),
        to: to.toISOString(),
        summary: summarizePremiumAdministration(
          projected.map((p) => p.account),
          now,
          process.env.PREMIUM_ACCESS_ENABLED === "true",
        ),
        history: {
          firstRecordedAccounts,
          currentTermsEnding,
          stripeInvoices: receipts.length,
          kofiPayments: kofi.length,
        },
        payments,
        members: members.slice((page - 1) * 25, page * 25),
        totalCount: members.length,
        page,
        totalPages,
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
}

export async function getAdminPremiumDetail(userId: number, now = new Date()) {
  return prisma.$transaction(
    async (tx) => {
      const user = await tx.users.findUnique({
        where: { id: userId },
        select: userSelect,
      });
      if (!user) throw new PremiumAdministrationError("USER_NOT_FOUND");
      const invoices = await tx.premium_stripe_invoices.findMany({
        where: { user_id: userId },
        select: invoiceSelection(now),
        orderBy: [{ paid_at: "desc" }, { invoice_id: "desc" }],
      });
      const kofi = await tx.premium_kofi_payments.findMany({
        where: { applied_user_id: userId },
        select: { paid_at: true, amount_cents: true, currency: true },
        orderBy: { paid_at: "desc" },
        take: 50,
      });
      const changes = await tx.premium_manual_changes.findMany({
        where: { user_id: userId },
        orderBy: [{ created_at: "desc" }, { operation_id: "desc" }],
        take: 50,
      });
      return {
        member: project(user, invoices, now).member,
        invoices: invoices
          .slice(0, 50)
          .map((i) => ({
            id: i.invoice_id,
            paidAt: i.paid_at.toISOString(),
            paidThrough: i.paid_through.toISOString(),
            interval: i.billing_interval,
            collectedCents: i.amount_paid_cents,
            refundedCents: i.refunded_amount_cents,
            grantedCredits: i.granted_credits,
            allowancesStoppedAt: i.allowances_stopped_at?.toISOString() ?? null,
            overdueAllowances: i._count.allowances,
          })),
        kofiPayments: kofi.map((p) => ({
          paidAt: p.paid_at.toISOString(),
          amountCents: p.amount_cents,
          currency: p.currency,
        })),
        changes: changes.map((c) => ({
          operationId: c.operation_id,
          actorUserId: c.actor_user_id,
          action: c.action,
          reason: c.reason,
          before: c.before,
          after: c.after,
          createdAt: c.created_at.toISOString(),
        })),
        historyLimited: true as const,
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
}

export async function changeManualPremium(
  userId: number,
  actorId: number,
  input: z.infer<typeof adminPremiumManualRequestBodySchema>,
  now = new Date(),
) {
  const request = adminPremiumManualRequestBodySchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const users = await tx.$queryRaw<
      { id: number }[]
    >`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
    if (!users.length) throw new PremiumAdministrationError("USER_NOT_FOUND");
    const previous = await tx.premium_manual_changes.findUnique({
      where: { operation_id: request.operationId },
    });
    if (previous) {
      const stored = previous.request as Record<string, unknown>;
      if (
        previous.user_id !== userId ||
        previous.actor_user_id !== actorId ||
        Object.keys(stored).length !== Object.keys(request).length ||
        Object.entries(request).some(([k, v]) => stored[k] !== v)
      )
        throw new PremiumAdministrationError("STALE_MEMBERSHIP");
      return { operationId: request.operationId, replayed: true };
    }
    const current = await tx.premium_memberships.findUnique({
      where: { user_id_source: { user_id: userId, source: "manual" } },
    });
    const plan = planManualPremiumChange(
      current
        ? {
            paidThrough: current.paid_through,
            revokedAt: current.revoked_at,
            updatedAt: current.updated_at,
          }
        : null,
      request,
      now,
    );
    const snapshot = (
      m: {
        paid_through: Date;
        revoked_at: Date | null;
        updated_at: Date;
      } | null,
    ) =>
      m
        ? {
            paidThrough: m.paid_through.toISOString(),
            revokedAt: m.revoked_at?.toISOString() ?? null,
            updatedAt: m.updated_at.toISOString(),
          }
        : {};
    const updated = await tx.premium_memberships.upsert({
      where: { user_id_source: { user_id: userId, source: "manual" } },
      create: {
        user_id: userId,
        source: "manual",
        paid_through: plan.paidThrough,
        revoked_at: plan.revokedAt,
      },
      update: {
        paid_through: plan.paidThrough,
        revoked_at: plan.revokedAt,
        updated_at: new Date(
          Math.max(now.getTime(), (current?.updated_at.getTime() ?? 0) + 1),
        ),
      },
    });
    await tx.premium_manual_changes.create({
      data: {
        operation_id: request.operationId,
        user_id: userId,
        actor_user_id: actorId,
        action: request.action,
        reason: request.reason,
        request,
        before: snapshot(current),
        after: snapshot(updated),
        created_at: now,
      },
    });
    return { operationId: request.operationId, replayed: false };
  });
}
