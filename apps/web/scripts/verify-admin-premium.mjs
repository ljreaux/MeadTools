import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, beforeEach, test } from "node:test";
import jwt from "jsonwebtoken";
import { createRequire, registerHooks } from "node:module";
import { NextRequest } from "next/server.js";

// This suite truncates only this dedicated local test database, never the preview.
const url = new URL(process.env.DATABASE_URL ?? "http://invalid");
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
assert.equal(url.pathname, "/meadtools_admin_premium_test");
Object.assign(process.env, {
  NODE_ENV: "test",
  ACCESS_TOKEN_SECRET: "admin-premium-offline-fixture",
  PREMIUM_ACCESS_ENABLED: "true",
  STRIPE_SECRET_KEY: "sk_test_offline_fixture",
});
const { default: prisma } = await import("../lib/prisma.ts");
const { changeManualPremium, getAdminPremiumReport, getAdminPremiumDetail } =
  await import("../lib/db/admin-premium.ts");
const {
  adminPremiumQueryParamsSchema,
  adminPremiumDetailResponseSchema,
  adminPremiumReportResponseSchema,
} = await import("@meadtools/api-contract/admin");
// Match the Next bundler's CJS default interop for direct Node route imports.
const require = createRequire(import.meta.url);
const googlePath = require.resolve("next-auth/providers/google");
registerHooks({
  resolve(specifier, context, next) {
    if (specifier !== "next-auth/providers/google")
      return next(specifier, context);
    const source = `import {createRequire} from "node:module"; const p=createRequire(${JSON.stringify(import.meta.url)})(${JSON.stringify(googlePath)}); export default p.default ?? p;`;
    return {
      url: `data:text/javascript,${encodeURIComponent(source)}`,
      shortCircuit: true,
    };
  },
});
const reportRoute = await import("../app/api/admin/premium/route.ts");
const memberRoute = await import("../app/api/admin/premium/[userId]/route.ts");
const now = new Date("2026-12-13T18:00:00Z");
const future = new Date("2027-01-12T18:00:00Z");
let admin, user;
beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    "TRUNCATE users, premium_kofi_payments CASCADE",
  );
  admin = await prisma.users.create({
    data: { email: `${randomUUID()}@fixture.invalid`, role: "admin" },
  });
  user = await prisma.users.create({
    data: { email: `${randomUUID()}@fixture.invalid` },
  });
});
after(() => prisma.$disconnect());
const input = (extra = {}) => ({
  operationId: randomUUID(),
  action: "grant",
  expectedUpdatedAt: null,
  paidThrough: future.toISOString(),
  reason: "Offline support fixture",
  confirmed: true,
  ...extra,
});
const membership = (source) =>
  prisma.premium_memberships.findUnique({
    where: { user_id_source: { user_id: user.id, source } },
  });
const request = (id, method = "GET", body) =>
  new NextRequest(`http://localhost/api/admin/premium/${user.id}`, {
    method,
    headers: {
      Authorization: `Bearer ${jwt.sign({ id }, process.env.ACCESS_TOKEN_SECRET)}`,
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
const context = () => ({
  params: Promise.resolve({ userId: String(user.id) }),
});

test("manual grant, extension and revocation are audited, retry-safe and leave providers/credits untouched", async () => {
  const stripe = await prisma.premium_memberships.create({
    data: { user_id: user.id, source: "stripe", paid_through: future },
  });
  const grant = input();
  await changeManualPremium(user.id, admin.id, grant, now);
  assert.equal(
    (await changeManualPremium(user.id, admin.id, grant, now)).replayed,
    true,
  );
  assert.equal(await prisma.premium_manual_changes.count(), 1);
  assert.equal(await prisma.credit_accounts.count(), 0);
  let manual = await membership("manual");
  await changeManualPremium(
    user.id,
    admin.id,
    input({
      action: "extend",
      expectedUpdatedAt: manual.updated_at.toISOString(),
      paidThrough: "2027-02-01T00:00:00Z",
    }),
    now,
  );
  manual = await membership("manual");
  await changeManualPremium(
    user.id,
    admin.id,
    input({
      action: "revoke",
      paidThrough: undefined,
      expectedUpdatedAt: manual.updated_at.toISOString(),
    }),
    now,
  );
  assert.equal(
    (await membership("manual")).revoked_at.toISOString(),
    now.toISOString(),
  );
  assert.deepEqual(await membership("stripe"), stripe);
  assert.equal(await prisma.premium_manual_changes.count(), 3);
  const detail = adminPremiumDetailResponseSchema.parse(
    await getAdminPremiumDetail(user.id, now),
  );
  assert.equal(detail.member.current, true);
  assert.equal(detail.changes.length, 3);
  await assert.rejects(
    () =>
      changeManualPremium(
        user.id,
        admin.id,
        { ...grant, reason: "Different request" },
        now,
      ),
    /STALE_MEMBERSHIP/,
  );
  await assert.rejects(
    () =>
      prisma.premium_manual_changes.update({
        where: { operation_id: grant.operationId },
        data: { reason: "Rewrite" },
      }),
    /append-only/,
  );
});
test("concurrent identical confirmations create one decision; concurrent stale grants cannot overwrite", async () => {
  const grant = input();
  const results = await Promise.all([
    changeManualPremium(user.id, admin.id, grant, now),
    changeManualPremium(user.id, admin.id, grant, now),
  ]);
  assert.equal(results.filter((r) => r.replayed).length, 1);
  const attempts = await Promise.allSettled([
    changeManualPremium(user.id, admin.id, input(), now),
    changeManualPremium(user.id, admin.id, input(), now),
  ]);
  assert.equal(attempts.filter((a) => a.status === "rejected").length, 2);
  assert.equal(await prisma.premium_manual_changes.count(), 1);
});
test("report deduplicates sources, handles payment blocks and paid cancellation, and separates currency totals", async () => {
  await prisma.premium_memberships.createMany({
    data: [
      {
        user_id: user.id,
        source: "stripe",
        paid_through: future,
        created_at: now,
      },
      {
        user_id: user.id,
        source: "manual",
        paid_through: future,
        created_at: now,
      },
    ],
  });
  await prisma.premium_stripe_subscriptions.create({
    data: {
      user_id: user.id,
      customer_id: "cus_fixture",
      subscription_id: "sub_fixture",
      status: "active",
      cancel_at_period_end: true,
    },
  });
  await prisma.premium_stripe_invoices.create({
    data: {
      user_id: user.id,
      invoice_id: "in_fixture",
      subscription_id: "sub_fixture",
      paid_at: now,
      paid_through: future,
      amount_paid_cents: 5000,
      refunded_amount_cents: 1000,
      billing_interval: "year",
    },
  });
  await prisma.premium_kofi_payments.createMany({
    data: [
      {
        message_id: "m1",
        transaction_id: "t1",
        email_digest: "a".repeat(64),
        paid_at: now,
        amount_cents: 500,
        currency: "EUR",
      },
      {
        message_id: "m2",
        transaction_id: "t2",
        email_digest: "b".repeat(64),
        paid_at: now,
        amount_cents: 500,
        currency: "USD",
      },
    ],
  });
  const filters = adminPremiumQueryParamsSchema.parse({
    from: now.toISOString(),
    to: "2026-12-14T00:00:00Z",
  });
  let report = adminPremiumReportResponseSchema.parse(
    await getAdminPremiumReport(filters, now),
  );
  assert.equal(report.summary.current, 1);
  assert.equal(report.summary.effective, 1);
  assert.equal(report.summary.canceling, 1);
  assert.equal(report.summary.sources.annual, 1);
  assert.equal(report.summary.sources.manual, 1);
  assert.equal(report.history.firstRecordedAccounts, 1);
  assert.equal(report.payments.length, 3);
  assert.equal(
    report.payments.find((p) => p.source === "stripe").cumulativeRefundsCents,
    1000,
  );
  await prisma.users.update({
    where: { id: user.id },
    data: { active: false },
  });
  report = await getAdminPremiumReport({ ...filters, status: "blocked" }, now);
  assert.equal(report.summary.current, 1);
  assert.equal(report.summary.effective, 0);
  assert.equal(report.totalCount, 1);
  assert.equal(
    (
      await getAdminPremiumReport(
        { ...filters, to: now.toISOString(), from: "2026-12-12T00:00:00Z" },
        now,
      )
    ).payments.length,
    0,
  );
});
test("search and pagination are bounded and source summary links select current sources", async () => {
  await prisma.premium_memberships.create({
    data: { user_id: user.id, source: "manual", paid_through: future },
  });
  await prisma.premium_memberships.create({
    data: { user_id: user.id, source: "stripe", paid_through: now },
  });
  const filters = adminPremiumQueryParamsSchema.parse({
    source: "stripe",
    status: "current",
  });
  assert.equal((await getAdminPremiumReport(filters, now)).totalCount, 0);
  assert.equal(
    (
      await getAdminPremiumReport(
        { ...filters, source: "manual", query: user.email },
        now,
      )
    ).totalCount,
    1,
  );
  assert.equal(
    (
      await getAdminPremiumReport(
        { ...filters, source: "all", query: "no-such-user" },
        now,
      )
    ).totalCount,
    0,
  );
});
test("all Premium endpoints reject non-admin users before reads or mutations", async () => {
  assert.equal((await reportRoute.GET(request(user.id))).status, 403);
  assert.equal(
    (await memberRoute.GET(request(user.id), context())).status,
    403,
  );
  assert.equal(
    (await memberRoute.POST(request(user.id, "POST", input()), context()))
      .status,
    403,
  );
  assert.equal(await prisma.premium_manual_changes.count(), 0);
  assert.equal(
    (
      await memberRoute.POST(
        request(admin.id, "POST", input({ confirmed: false })),
        context(),
      )
    ).status,
    400,
  );
  assert.equal(
    (await memberRoute.GET(request(admin.id), context())).status,
    200,
  );
});

test("audit failure rolls back the membership and a reused operation cannot target another account", async () => {
  await assert.rejects(() => changeManualPremium(user.id, -1, input(), now));
  assert.equal(await membership("manual"), null);
  const grant = input();
  await changeManualPremium(user.id, admin.id, grant, now);
  await assert.rejects(
    () => changeManualPremium(admin.id, admin.id, grant, now),
    /STALE_MEMBERSHIP/,
  );
  assert.equal(
    await prisma.premium_memberships.count({ where: { user_id: admin.id } }),
    0,
  );
});

test("list pages are stable and account restrictions and overdue deliveries remain visible", async () => {
  for (let i = 0; i < 26; i++)
    await prisma.users.create({
      data: {
        email: `page-${i}@fixture.invalid`,
        premium_memberships: {
          create: { source: "manual", paid_through: future },
        },
      },
    });
  const filters = adminPremiumQueryParamsSchema.parse({ query: "page-" });
  const first = await getAdminPremiumReport(filters, now);
  const second = await getAdminPremiumReport({ ...filters, page: 2 }, now);
  assert.equal(first.members.length, 25);
  assert.equal(second.members.length, 1);
  assert.equal(first.totalCount, 26);
  assert.equal(first.totalPages, 2);
  assert.ok(second.members[0].id > first.members.at(-1).id);
  assert.equal(
    (await getAdminPremiumReport({ ...filters, page: 99 }, now)).page,
    2,
  );
  await prisma.premium_memberships.create({
    data: { user_id: user.id, source: "stripe", paid_through: future },
  });
  await prisma.credit_accounts.create({
    data: { user_id: user.id, payment_restricted_at: now },
  });
  await prisma.premium_stripe_invoices.create({
    data: {
      user_id: user.id,
      invoice_id: "in_due",
      subscription_id: "sub_due",
      paid_at: now,
      paid_through: future,
      amount_paid_cents: 5000,
      billing_interval: "year",
      allowances: { create: { allowance_index: 0, due_at: now } },
    },
  });
  let detail = await getAdminPremiumDetail(user.id, now);
  assert.equal(detail.member.current, true);
  assert.equal(detail.member.effective, false);
  assert.equal(detail.member.attention, true);
  assert.equal(detail.member.overdueAllowances, 1);
  await prisma.premium_stripe_invoices.update({
    where: { invoice_id: "in_due" },
    data: { allowances_stopped_at: now },
  });
  detail = await getAdminPremiumDetail(user.id, now);
  assert.equal(detail.member.overdueAllowances, 0);
});

test("reporting windows inconsistent with the default end return a client error", async () => {
  const req = new NextRequest(
    "http://localhost/api/admin/premium?from=2100-01-01T00:00:00Z",
    {
      headers: {
        Authorization: `Bearer ${jwt.sign({ id: admin.id }, process.env.ACCESS_TOKEN_SECRET)}`,
      },
    },
  );
  assert.equal((await reportRoute.GET(req)).status, 400);
});
