import assert from "node:assert/strict";
import test from "node:test";
import {
  chatAccessStatusResponseSchema,
  createChatAccessGrantRequestBodySchema,
  createChatCreditGrantRequestBodySchema,
  creditPaymentRecoveryAdministrationResponseSchema,
  resolveCreditPaymentRecoveryRequestBodySchema,
  updateChatAccessAdministrationRequestBodySchema,
  adminChatUsageQueryParamsSchema,
  adminChatUsageReportResponseSchema,
  adminAuthErrorResponseSchema,
  adminBrewDetailResponseSchema,
  adminBrewsPageResponseSchema,
  adminSummaryResponseSchema,
  createBjcpIngredientResponseSchema,
  rebuildEstimatedAbvResponseSchema,
  adminRecipeListItemResponseSchema,
  adminRecipesQueryParamsSchema,
  adminUserResponseSchema,
  updateAdminUserRequestBodySchema,
} from "../src/zod/admin";

test("admin schemas preserve query and partial update shapes", () => {
  assert.equal(
    adminRecipesQueryParamsSchema.safeParse({
      page: "1",
      limit: "20",
      query: "traditional",
    }).success,
    true,
  );
  assert.equal(
    updateAdminUserRequestBodySchema.safeParse({ updateToken: true }).success,
    true,
  );
});

test("admin user schema preserves nullable authentication fields", () => {
  assert.equal(
    adminUserResponseSchema.safeParse({
      id: 1,
      email: "admin@example.com",
      password: null,
      google_id: null,
      role: "admin",
      hydro_token: null,
      public_username: null,
      google_avatar_url: null,
      show_google_avatar: false,
      active: true,
    }).success,
    true,
  );
});

test("admin errors retain exact public literals", () => {
  assert.equal(
    adminAuthErrorResponseSchema.safeParse({
      error: "Forbidden – admin access required.",
    }).success,
    true,
  );
  assert.equal(
    adminAuthErrorResponseSchema.safeParse({ error: "Forbidden" }).success,
    false,
  );
});

test("chat beta access schemas preserve explicit grants and the global rollout mode", () => {
  assert.deepEqual(
    updateChatAccessAdministrationRequestBodySchema.parse({
      mode: "all_active_users",
    }),
    { mode: "all_active_users" },
  );
  assert.deepEqual(
    updateChatAccessAdministrationRequestBodySchema.parse({ photosEnabled: true }),
    { photosEnabled: true },
  );
  assert.equal(updateChatAccessAdministrationRequestBodySchema.safeParse({}).success, false);
  assert.deepEqual(
    createChatAccessGrantRequestBodySchema.parse({ userId: 24 }),
    { userId: 24 },
  );
  assert.deepEqual(
    createChatCreditGrantRequestBodySchema.parse({
      userId: 24,
      creditAmount: 2_500,
    }),
    { userId: 24, creditAmount: 2_500 },
  );
  assert.deepEqual(
    chatAccessStatusResponseSchema.parse({
      chatEnabled: true,
      mode: "beta_allowlist",
      granted: true,
      paymentRestricted: false,
    }),
    {
      chatEnabled: true,
      // Older servers leave this out.
      photosEnabled: false,
      mode: "beta_allowlist",
      granted: true,
      paymentRestricted: false,
    },
  );
  assert.equal(
    createChatAccessGrantRequestBodySchema.safeParse({ userId: 0 }).success,
    false,
  );
  assert.equal(
    createChatCreditGrantRequestBodySchema.safeParse({
      userId: 24,
      creditAmount: 0,
    }).success,
    false,
  );
  assert.equal(
    updateChatAccessAdministrationRequestBodySchema.safeParse({
      mode: "everyone",
    }).success,
    false,
  );
});

test("payment recovery schemas preserve immutable recovery details and operator resolution", () => {
  const recoveryId = "41efce94-d0c6-4d17-b8fd-aedb7dbe3f6c";
  assert.equal(
    creditPaymentRecoveryAdministrationResponseSchema.safeParse({
      recoveries: [
        {
          id: recoveryId,
          kind: "stripe_refund",
          status: "review_required",
          externalReference: "re_123",
          amountCents: 540,
          currency: "usd",
          creditDelta: -5_000,
          resolutionCreditDelta: null,
          resolutionNote: null,
          createdAt: "2026-08-09T00:00:00.000Z",
          resolvedAt: null,
          userId: 24,
          email: "user@example.com",
          publicUsername: null,
          paymentRestricted: true,
          stripeDashboardUrl:
            "https://dashboard.stripe.com/test/disputes/du_123",
          packId: "starter",
          packCredits: 5_000,
        },
      ],
    }).success,
    true,
  );
  assert.deepEqual(
    resolveCreditPaymentRecoveryRequestBodySchema.parse({
      creditDelta: 0,
      note: "Refund reconciled after support review.",
      releaseChat: true,
    }),
    {
      creditDelta: 0,
      note: "Refund reconciled after support review.",
      releaseChat: true,
    },
  );
});

test("chat usage reporting schemas accept settled ledger-backed operational data", () => {
  assert.deepEqual(
    adminChatUsageQueryParamsSchema.parse({
      from: "2026-08-01T00:00:00.000Z",
      to: "2026-08-16T00:00:00.000Z",
      status: "completed",
      page: "2",
      limit: "25",
    }),
    {
      from: "2026-08-01T00:00:00.000Z",
      to: "2026-08-16T00:00:00.000Z",
      status: "completed",
      page: 2,
      limit: 25,
    },
  );

  const metric = {
    requestCount: 1,
    completedTurns: 1,
    failedTurns: 0,
    pendingTurns: 0,
    unpricedCompletedTurns: 0,
    providerCalls: 2,
    inputTokens: 1_200,
    cachedInputTokens: 800,
    outputTokens: 200,
    totalTokens: 1_400,
    chargedCredits: 35,
    providerCostPicousd: "12000000000",
    creditEquivalentPicousd: "35000000000",
    estimatedSpreadPicousd: "23000000000",
  };
  assert.equal(
    adminChatUsageReportResponseSchema.safeParse({
      filters: {
        from: "2026-08-01T00:00:00.000Z",
        to: "2026-08-16T00:00:00.000Z",
        environment: "production",
        model: "gpt-5.4-mini",
        status: "completed",
        userId: null,
        query: null,
        page: 1,
        limit: 25,
      },
      summary: {
        ...metric,
        activeUsers: 1,
        paymentRestrictedAccounts: 0,
        pendingPaymentRecoveries: 0,
      },
      daily: [{ ...metric, day: "2026-08-15" }],
      models: [{ ...metric, provider: "openai", model: "gpt-5.4-mini" }],
      users: [
        {
          ...metric,
          userId: 24,
          email: "user@example.com",
          publicUsername: "meadmaker",
          active: true,
          chatEnabled: true,
          paymentRestricted: false,
          availableCredits: 965,
          lastActivityAt: "2026-08-15T10:00:00.000Z",
        },
      ],
      totalUsers: 1,
    }).success,
    true,
  );
  assert.equal(
    adminChatUsageQueryParamsSchema.safeParse({ status: "unknown" }).success,
    false,
  );
});

test("recipe list items keep the selected cover when the server sends one", () => {
  const cover = adminRecipeListItemResponseSchema.pick({ cover_image_id: true });
  const cover_image_id = "00000000-0000-4000-8000-000000000001";

  assert.deepEqual(cover.parse({ cover_image_id }), { cover_image_id });
  assert.equal(cover.safeParse({ cover_image_id: null }).success, true);
  assert.equal(cover.safeParse({}).success, true);
  assert.equal(cover.safeParse({ cover_image_id: "cover" }).success, false);
});

test("adding a BJCP ingredient replies with how many were added", () => {
  assert.equal(createBjcpIngredientResponseSchema.safeParse({ count: 1 }).success, true);
  assert.equal(createBjcpIngredientResponseSchema.safeParse({ id: "1" }).success, false);
});

test("admin dashboard replies match what the server sends", () => {
  const summary = {
    users: 1, brews: 2, activeBrews: 1, recipes: 3,
    privateRecipes: 1, yeasts: 4, ingredients: 5, additives: 6,
  };
  assert.deepEqual(adminSummaryResponseSchema.parse(summary), summary);

  const page = {
    brews: [
      {
        id: "brew-id", name: null, start_date: "2026-08-15T10:00:00.000Z", end_date: null,
        stage: "PRIMARY", batch_number: null, current_volume_liters: 4,
        gravity_unit_preference: "SG", latest_gravity: 1.05, cover_image_id: null,
        public: false, recipe_id: null, recipe_name: null, entry_count: 2,
        owner: { displayName: "meadmaker" },
      },
    ],
    totalCount: 1, totalPages: 1, page: 1, limit: 10,
  };
  assert.deepEqual(adminBrewsPageResponseSchema.parse(page), page);

  const rebuild = {
    scope: "all", dryRun: false, total: 12, processed: 10, remaining: 2, nextCursor: "brew-id",
  };
  assert.deepEqual(rebuildEstimatedAbvResponseSchema.parse(rebuild), rebuild);
  assert.equal(
    rebuildEstimatedAbvResponseSchema.safeParse({ ...rebuild, nextCursor: null }).success,
    true,
  );
});

test("an admin's brew detail keeps any entry data", () => {
  const entry = {
    id: "entry", datetime: "2026-08-15T10:00:00.000Z", type: "GRAVITY", title: null, note: null,
    gravity: 1.05, temperature: null, temp_units: null, data: { readingRole: "OG", display: { enteredUnit: "SG" } },
  };
  const brew = {
    id: "brew-id", name: null, start_date: "2026-08-15T10:00:00.000Z", end_date: null,
    stage: "PRIMARY", batch_number: null, current_volume_liters: 4,
    gravity_unit_preference: "SG", latest_gravity: 1.05, cover_image_id: null,
    public: false, recipe_id: null, recipe_name: null, entry_count: 1,
    owner: { displayName: "brewer@example.com" }, recipe_snapshot: null,
    entries: [entry], entries_by_stage: [{ stage: "PRIMARY", entries: [entry] }], logs: [],
  };
  assert.deepEqual(adminBrewDetailResponseSchema.parse(brew), brew);
});
