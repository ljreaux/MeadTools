import assert from "node:assert/strict";
import test from "node:test";
import {
  adminPremiumManualRequestBodySchema,
  adminPremiumQueryParamsSchema,
} from "../src/zod/admin";
const request = {
  operationId: "baf45259-5b32-48a5-8736-dc9abaec79c0",
  action: "grant",
  expectedUpdatedAt: null,
  paidThrough: "2027-01-01T00:00:00.000Z",
  reason: "Support request",
  confirmed: true,
};
test("manual changes require confirmation, reason, valid dates and a stable operation ID", () => {
  assert.equal(
    adminPremiumManualRequestBodySchema.safeParse(request).success,
    true,
  );
  for (const change of [
    { confirmed: false },
    { reason: " " },
    { operationId: "bad" },
    { expectedUpdatedAt: "bad" },
    { paidThrough: undefined },
    { source: "stripe" },
    { credits: 1000 },
  ])
    assert.equal(
      adminPremiumManualRequestBodySchema.safeParse({ ...request, ...change })
        .success,
      false,
    );
  assert.equal(
    adminPremiumManualRequestBodySchema.safeParse({
      ...request,
      action: "revoke",
      paidThrough: undefined,
    }).success,
    true,
  );
});
test("report filters constrain paging, sources and half-open date windows", () => {
  assert.equal(adminPremiumQueryParamsSchema.parse({}).page, 1);
  for (const value of [
    { page: "0" },
    { source: "anything" },
    { interval: "week" },
    { status: "paid" },
    { from: "2026-12-14T00:00:00Z", to: "2026-12-13T00:00:00Z" },
  ])
    assert.equal(adminPremiumQueryParamsSchema.safeParse(value).success, false);
});

test("report bounds compare instants with different fractional precision", () => {
  assert.equal(
    adminPremiumQueryParamsSchema.safeParse({
      from: "2026-12-13T00:00:00Z",
      to: "2026-12-13T00:00:00.100Z",
    }).success,
    true,
  );
  assert.equal(
    adminPremiumQueryParamsSchema.safeParse({
      from: "2026-12-13T00:00:00Z",
      to: "2026-12-13T00:00:00.000Z",
    }).success,
    false,
  );
});
