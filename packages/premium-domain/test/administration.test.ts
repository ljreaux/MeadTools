import assert from "node:assert/strict";
import test from "node:test";
import {
  projectPremiumAdministration,
  summarizePremiumAdministration,
  planManualPremiumChange,
  type PremiumAdminAccount,
} from "../src/index";
const now = new Date("2026-12-13T18:00:00Z");
const future = new Date("2027-01-12T18:00:00Z");
const account = (
  extra: Partial<PremiumAdminAccount> = {},
): PremiumAdminAccount => ({
  id: 1,
  active: true,
  paymentRestricted: false,
  cancelAtRenewal: false,
  subscriptionStatus: "active",
  interval: "month",
  grandfathered: false,
  overdueAllowances: 0,
  openRecoveries: 0,
  memberships: [{ source: "stripe", paidThrough: future, revokedAt: null }],
  ...extra,
});
test("overlapping sources count one entitled account and overlapping current sources", () => {
  const summary = summarizePremiumAdministration(
    [
      account({
        grandfathered: true,
        memberships: [
          ...account().memberships,
          { source: "kofi", paidThrough: future, revokedAt: null },
          { source: "manual", paidThrough: future, revokedAt: null },
        ],
      }),
    ],
    now,
    true,
  );
  assert.equal(summary.current, 1);
  assert.equal(summary.effective, 1);
  assert.deepEqual(summary.sources, {
    stripe: 1,
    kofi: 1,
    manual: 1,
    monthly: 1,
    annual: 0,
    unknownInterval: 0,
    grandfathered: 1,
  });
});
test("renewal cancellation does not immediately expire or block paid access", () => {
  const p = projectPremiumAdministration(
    account({ cancelAtRenewal: true, subscriptionStatus: "active" }),
    now,
    true,
  );
  assert.equal(p.current, true);
  assert.equal(p.effective, true);
  assert.equal(p.canceling, true);
});
test("expiry boundary is exclusive and revocation overrides a future term", () => {
  assert.equal(
    projectPremiumAdministration(
      account({
        memberships: [{ source: "stripe", paidThrough: now, revokedAt: null }],
      }),
      now,
      true,
    ).expired,
    true,
  );
  const p = projectPremiumAdministration(
    account({
      memberships: [{ source: "stripe", paidThrough: future, revokedAt: now }],
    }),
    now,
    true,
  );
  assert.equal(p.current, false);
  assert.equal(p.revoked, true);
});
test("effective access respects activation, restriction and environment gate independently", () => {
  for (const a of [
    account({ active: false }),
    account({ paymentRestricted: true }),
  ]) {
    const p = projectPremiumAdministration(a, now, true);
    assert.equal(p.current, true);
    assert.equal(p.effective, false);
    assert.equal(p.blocked, true);
  }
  assert.equal(
    projectPremiumAdministration(account(), now, false).blocked,
    true,
  );
});
test("expiring is based on the last current source and includes the exact 30-day boundary", () => {
  assert.equal(
    projectPremiumAdministration(account(), now, true).expiring,
    true,
  );
  const a = account({
    memberships: [
      ...account().memberships,
      { source: "manual", paidThrough: new Date(+future + 1), revokedAt: null },
    ],
  });
  assert.equal(projectPremiumAdministration(a, now, true).expiring, false);
});
test("payment problems and due deliveries surface without changing entitlement", () => {
  for (const a of [
    account({ subscriptionStatus: "past_due" }),
    account({ overdueAllowances: 1 }),
    account({ openRecoveries: 1 }),
  ]) {
    const p = projectPremiumAdministration(a, now, true);
    assert.equal(p.attention, true);
    assert.equal(p.current, true);
  }
});
test("source intervals partition Stripe and expired sources never inflate current totals", () => {
  const summary = summarizePremiumAdministration(
    [
      account({ id: 1, interval: "year" }),
      account({ id: 2, interval: null }),
      account({
        id: 3,
        memberships: [{ source: "manual", paidThrough: now, revokedAt: null }],
      }),
    ],
    now,
    true,
  );
  assert.equal(summary.current, 2);
  assert.equal(summary.sources.annual, 1);
  assert.equal(summary.sources.unknownInterval, 1);
  assert.equal(summary.sources.manual, 0);
  assert.throws(
    () => summarizePremiumAdministration([account(), account()], now, true),
    /Duplicate/,
  );
});
const current = { paidThrough: future, revokedAt: null, updatedAt: now };
test("manual grants require a new future term and extensions strictly increase an active term", () => {
  assert.equal(
    planManualPremiumChange(
      null,
      {
        action: "grant",
        paidThrough: future.toISOString(),
        expectedUpdatedAt: null,
      },
      now,
    ).paidThrough.getTime(),
    +future,
  );
  assert.throws(
    () =>
      planManualPremiumChange(
        current,
        {
          action: "grant",
          paidThrough: future.toISOString(),
          expectedUpdatedAt: now.toISOString(),
        },
        now,
      ),
    /INVALID_CHANGE/,
  );
  assert.throws(
    () =>
      planManualPremiumChange(
        current,
        {
          action: "extend",
          paidThrough: future.toISOString(),
          expectedUpdatedAt: now.toISOString(),
        },
        now,
      ),
    /INVALID_CHANGE/,
  );
  assert.throws(
    () =>
      planManualPremiumChange(
        null,
        {
          action: "extend",
          paidThrough: future.toISOString(),
          expectedUpdatedAt: null,
        },
        now,
      ),
    /INVALID_CHANGE/,
  );
  assert.throws(
    () =>
      planManualPremiumChange(
        null,
        {
          action: "grant",
          paidThrough: now.toISOString(),
          expectedUpdatedAt: null,
        },
        now,
      ),
    /INVALID_CHANGE/,
  );
  assert.throws(
    () =>
      planManualPremiumChange(
        null,
        { action: "grant", paidThrough: "invalid", expectedUpdatedAt: null },
        now,
      ),
    /INVALID_CHANGE/,
  );
});
test("stale manual decisions fail before granting or revoking", () => {
  assert.throws(
    () =>
      planManualPremiumChange(
        current,
        { action: "revoke", expectedUpdatedAt: null },
        now,
      ),
    /STALE_MEMBERSHIP/,
  );
  const revoke = planManualPremiumChange(
    current,
    { action: "revoke", expectedUpdatedAt: now.toISOString() },
    now,
  );
  assert.equal(revoke.revokedAt, now);
  assert.equal(revoke.paidThrough, future);
  assert.throws(
    () =>
      planManualPremiumChange(
        { ...current, revokedAt: now },
        { action: "revoke", expectedUpdatedAt: now.toISOString() },
        now,
      ),
    /INVALID_CHANGE/,
  );
});

test("an already canceled or expired Stripe subscription is not an upcoming renewal cancellation", () => {
  assert.equal(
    projectPremiumAdministration(
      account({ cancelAtRenewal: true, subscriptionStatus: "canceled" }),
      now,
      true,
    ).canceling,
    false,
  );
  assert.equal(
    projectPremiumAdministration(
      account({
        cancelAtRenewal: true,
        memberships: [{ source: "stripe", paidThrough: now, revokedAt: null }],
      }),
      now,
      true,
    ).canceling,
    false,
  );
});
