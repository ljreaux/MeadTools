import assert from "node:assert/strict";
import prisma from "../../prisma.ts";
import { getStripeClient } from "../stripe.ts";
import { schedulePremiumPlanChange } from "../premium-plan-change.ts";

// Dummy credentials only. Reject every unmocked database/Stripe operation,
// including invoice creation, credit changes and immediate subscription updates.
const stripe = getStripeClient();
stripe._requestSender.request = () => { throw new Error("Unmocked Stripe request in offline fixture"); };
const target = process.argv[2];
assert.ok(["month", "year"].includes(target));
const current = target === "year" ? "month" : "year";
const renewal = Date.parse("2027-01-10T22:08:29Z") / 1000;
const periodStart = Date.parse(current === "month" ? "2026-12-10T22:08:29Z" : "2026-01-10T22:08:29Z") / 1000;
const subscription = {
  id: "sub_fixture", customer: "cus_fixture", status: "active",
  cancel_at_period_end: false, schedule: null,
  // Older than the current paid period: the interval switch must not reuse it.
  billing_cycle_anchor: Date.parse("2025-11-10T22:08:29Z") / 1000,
  metadata: { meadtools_user_id: "42" },
  items: { data: [{ id: "si_fixture", quantity: 1,
    current_period_start: periodStart, current_period_end: renewal,
    price: { id: `price_${current}`, currency: "usd", unit_amount: current === "month" ? 500 : 5000,
      recurring: { interval: current, interval_count: 1 } },
  }] },
};
const original = structuredClone(subscription);
const link = { user_id: 42, subscription_id: subscription.id, customer_id: subscription.customer };
let locked = false;
let schedule = null;
let creates = 0;
let updates = 0;
const tx = new Proxy({
  $queryRaw: async (_query, userId) => { assert.equal(userId, 42); locked = true; return [{ id: 42 }]; },
  users: { findUnique: async () => {
    assert.ok(locked);
    return { active: true, credit_account: null, premium_memberships: [
      { source: "stripe", paid_through: new Date("2099-01-01"), revoked_at: null },
    ] };
  } },
  premium_stripe_subscriptions: {
    findUnique: async () => { assert.ok(locked); return link; },
    update: async ({ data }) => { assert.ok(locked); Object.assign(link, data); return link; },
  },
}, { get(object, key) {
  if (!(key in object)) throw new Error(`Unmocked transaction operation: ${String(key)}`);
  return object[key];
} });
prisma.$transaction = async (fn) => {
  locked = false;
  try { return await fn(tx); } finally { locked = false; }
};
stripe.subscriptions.retrieve = async (id) => { assert.equal(id, subscription.id); return structuredClone(subscription); };
stripe.subscriptionSchedules.create = async ({ from_subscription }) => {
  assert.equal(from_subscription, subscription.id);
  creates++;
  schedule = { id: "sub_sched_fixture", subscription: subscription.id, status: "active", metadata: {},
    current_phase: { start_date: periodStart, end_date: renewal } };
  subscription.schedule = schedule.id;
  return structuredClone(schedule);
};
stripe.subscriptionSchedules.retrieve = async (id) => { assert.equal(id, schedule.id); return structuredClone(schedule); };
stripe.subscriptionSchedules.update = async (id, params) => {
  assert.equal(id, schedule.id);
  assert.equal(params.end_behavior, "release");
  assert.equal(params.proration_behavior, "none");
  assert.equal(params.phases.length, 2);
  const [paid, next] = params.phases;
  assert.equal(paid.start_date, periodStart);
  assert.equal(paid.end_date, renewal);
  assert.equal(paid.billing_cycle_anchor, undefined, "preserve the current paid billing cycle");
  assert.equal(paid.proration_behavior, "none");
  assert.deepEqual(paid.items, [{ price: `price_${current}`, quantity: 1 }]);
  assert.equal(next.start_date, renewal);
  assert.equal(next.billing_cycle_anchor, "phase_start", "charge for the new interval at renewal, not the old anchor");
  assert.deepEqual(next.duration, { interval: target, interval_count: 1 });
  assert.deepEqual(next.items, [{ price: `price_${target}`, quantity: 1 }]);
  assert.equal(next.proration_behavior, "none");
  assert.deepEqual(next.metadata, { meadtools_user_id: "42" });
  schedule.metadata = params.metadata;
  updates++;
  return structuredClone(schedule);
};

// Cover both creating a schedule and retrying a change on its existing schedule.
for (let attempt = 0; attempt < 2; attempt++) {
  const result = await schedulePremiumPlanChange(42, target);
  assert.deepEqual(result, { interval: target, effectiveAt: new Date(renewal * 1000).toISOString() });
  assert.equal(link.scheduled_interval, target);
  assert.deepEqual(subscription.items, original.items);
  assert.equal(subscription.billing_cycle_anchor, original.billing_cycle_anchor);
}
assert.equal(creates, 1);
assert.equal(updates, 2);
await prisma.$disconnect();
