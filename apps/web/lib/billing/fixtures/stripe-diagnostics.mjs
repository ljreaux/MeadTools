import assert from "node:assert/strict";
import Stripe from "stripe";
import * as billing from "../stripe.ts";

const sensitive = "private-fixture-payload";
const permissionError = new Stripe.errors.StripePermissionError({
  type: "invalid_request_error", code: "more_permissions_required",
  statusCode: 403, requestId: "req_fixture123",
  message: sensitive, headers: { authorization: sensitive },
  payment_intent: { client_secret: sensitive },
});
const expected = {
  type: "StripePermissionError", code: "more_permissions_required",
  statusCode: 403, requestId: "req_fixture123",
};

switch (process.argv[2]) {
  case "diagnostics": {
    // The SDK inherits Error.name, which previously hid permission failures.
    assert.equal(permissionError.name, "Error");
    assert.deepEqual(billing.stripeErrorLogDetails(permissionError), expected);
    assert.equal(JSON.stringify(billing.stripeErrorLogDetails(permissionError)).includes(sensitive), false);
    assert.deepEqual(billing.stripeErrorLogDetails(new Stripe.errors.StripeConnectionError({ message: sensitive })), {
      type: "StripeConnectionError",
    });
    assert.deepEqual(billing.stripeErrorLogDetails(new Error(sensitive)), { type: "Error" });
    assert.deepEqual(billing.stripeErrorLogDetails({ ...expected, message: sensitive }), { type: "UnknownError" });
    assert.deepEqual(billing.stripeErrorLogDetails(null), { type: "UnknownError" });
    assert.deepEqual(billing.stripeErrorLogDetails(sensitive), { type: "UnknownError" });
    for (const invalid of [
      { code: sensitive + "\nextra-log-line", requestId: sensitive, statusCode: "403" },
      { code: "rk_live_offline_fixture", requestId: "req_fixture\nextra-log-line", statusCode: 999 },
      { code: "sk_test_offline_fixture", requestId: { token: sensitive }, statusCode: NaN },
      { code: "whsec_offline_fixture", requestId: "req_" + "x".repeat(200), statusCode: 403.5 },
      { code: "x".repeat(200), requestId: "req_", statusCode: 200 },
    ]) {
      const error = new Stripe.errors.StripePermissionError({ message: sensitive, ...invalid });
      assert.deepEqual(billing.stripeErrorLogDetails(error), { type: "StripePermissionError" });
    }
    // Even a manipulated SDK error must not turn its type into a log payload.
    Object.defineProperty(permissionError, "type", { value: sensitive });
    assert.equal(billing.stripeErrorLogDetails(permissionError).type, "StripeError");
    break;
  }
  case "dispute-links": {
    for (const prefix of ["sk_test_", "rk_test_", "sk_live_", "rk_live_"]) {
      process.env.STRIPE_SECRET_KEY = `${prefix}offline_fixture`;
      const mode = prefix.includes("_test_") ? "test/" : "";
      assert.equal(billing.stripeDashboardRecordUrl("customers", "cus_fixture"), `https://dashboard.stripe.com/${mode}customers/cus_fixture`);
      assert.equal(billing.stripeDashboardRecordUrl("subscriptions", "sub_fixture/?q=1"), `https://dashboard.stripe.com/${mode}subscriptions/sub_fixture%2F%3Fq%3D1`);
      assert.equal(billing.stripeDashboardDisputeUrl("dp_fixture"), `https://dashboard.stripe.com/${mode}disputes/dp_fixture`);
      assert.equal(billing.stripeDashboardDisputeUrl("dp_fixture/?query=value"), `https://dashboard.stripe.com/${mode}disputes/dp_fixture%2F%3Fquery%3Dvalue`);
    }
    delete process.env.STRIPE_SECRET_KEY;
    assert.equal(billing.stripeDashboardDisputeUrl("dp_fixture"), "https://dashboard.stripe.com/disputes/dp_fixture");
    break;
  }
  case "webhook": {
    const { default: prisma } = await import("../../prisma.ts");
    const { POST } = await import("../../../app/api/webhooks/stripe/route.ts");
    const stripe = billing.getStripeClient();
    stripe._requestSender.request = () => { throw new Error("Unmocked Stripe request in offline fixture"); };
    const link = { user_id: 42, customer_id: "cus_fixture", subscription_id: "sub_fixture" };
    const tx = new Proxy({
      $queryRaw: async () => [{ id: 42 }],
      premium_stripe_subscriptions: { findUnique: async () => link },
    }, { get(object, key) {
      if (!(key in object)) throw new Error(`Unmocked transaction operation: ${String(key)}`);
      return object[key];
    } });
    prisma.premium_stripe_subscriptions.findUnique = async () => link;
    prisma.$transaction = async (fn) => fn(tx);
    stripe.webhooks.constructEvent = () => ({
      id: "evt_fixture", type: "customer.subscription.updated",
      data: { object: { id: "sub_fixture", metadata: { meadtools_user_id: "42" } } },
    });
    stripe.subscriptions.retrieve = async () => { throw permissionError; };
    const originalError = console.error;
    const logs = [];
    console.error = (...args) => logs.push(args);
    try {
      const response = await POST(new Request("https://meadtools.test/api/webhooks/stripe", {
        method: "POST", headers: { "stripe-signature": "offline-signature" }, body: "{}",
      }));
      assert.equal(response.status, 500);
      assert.deepEqual(await response.json(), { error: "Unable to fulfill Stripe webhook." });
      assert.equal(logs.length, 1);
      assert.deepEqual(logs[0][1], { eventId: "evt_fixture", eventType: "customer.subscription.updated", error: expected });
      assert.equal(JSON.stringify(logs).includes(sensitive), false);
    } finally {
      console.error = originalError;
      await prisma.$disconnect();
    }
    break;
  }
  default: throw new Error("Unknown fixture scenario");
}
