import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { getRecipeResponseSchema } from "@meadtools/api-contract";
import { calculateRecipeDerivedApiResponse } from "@meadtools/core/derived";
import type { RecipeDataV2Input } from "@meadtools/api-contract";
import {
  createMeadToolsApiClient,
  MeadToolsApiError,
  MeadToolsContractError,
  type ApiRequestInit
} from "../src/index";

test("logs in and validates refresh responses through the shared contract", async () => {
  const requests: Array<{ url: string; init: ApiRequestInit }> = [];
  const responses = [
    {
      message: "Successfully logged in!",
      accessToken: "access-token",
      refreshToken: "refresh-token",
      role: "user",
      email: "brewer@example.com",
      id: 42
    },
    { accessToken: "refreshed-access-token" }
  ];
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test/",
    fetch: async (url, init) => {
      requests.push({ url, init });
      return {
        ok: true,
        status: 200,
        json: async () => responses.shift()
      };
    }
  });

  const session = await client.login({
    email: "brewer@example.com",
    password: "secret"
  });
  const refreshed = await client.refreshAccessToken({
    email: session.email,
    refreshToken: session.refreshToken
  });

  assert.equal(session.id, 42);
  assert.equal(refreshed.accessToken, "refreshed-access-token");
  assert.deepEqual(
    requests.map(({ url, init }) => [url, init.method]),
    [
      ["https://meadtools.test/api/auth/login", "POST"],
      ["https://meadtools.test/api/auth/refresh", "POST"]
    ]
  );
});

test("exchanges a Google ID token for a refreshable MeadTools session", async () => {
  let request: { url: string; init: ApiRequestInit } | undefined;
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async (url, init) => {
      request = { url, init };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          token: "access-token",
          accessToken: "access-token",
          refreshToken: "refresh-token",
          user: {
            id: 42,
            email: "brewer@example.com",
            role: "user"
          }
        })
      };
    }
  });

  const session = await client.signInWithGoogle("google-id-token");

  assert.equal(session.refreshToken, "refresh-token");
  assert.deepEqual(request, {
    url: "https://meadtools.test/api/auth/verify-token",
    init: {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json"
      },
      body: JSON.stringify({
        token: "google-id-token",
        provider: "google"
      })
    }
  });
});

test("asks for a Google account only when the person agreed", async () => {
  const bodies: unknown[] = [];
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async (_url, init) => {
      bodies.push(JSON.parse(String(init.body)));
      return {
        ok: true,
        status: 200,
        json: async () => ({
          token: "access-token",
          accessToken: "access-token",
          refreshToken: "refresh-token",
          user: { id: 43, email: "new@example.com", role: "user" }
        })
      };
    }
  });

  await client.signInWithGoogle("google-id-token", { createAccount: true });

  assert.deepEqual(bodies, [{ token: "google-id-token", provider: "google", createAccount: true }]);
});

test("signs in with Apple and rejects a short nonce before sending", async () => {
  const requests: { url: string; body: unknown }[] = [];
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async (url, init) => {
      requests.push({ url, body: JSON.parse(String(init.body)) });
      return {
        ok: true,
        status: 200,
        json: async () => ({
          token: "access-token",
          accessToken: "access-token",
          refreshToken: "refresh-token",
          user: { id: 45, email: "relay@privaterelay.appleid.com", role: "user" }
        })
      };
    }
  });

  const input = { identityToken: "apple-jwt", authorizationCode: "code", nonce: "0123456789abcdef0123", createAccount: true };
  const session = await client.signInWithApple(input);

  assert.equal(session.user.id, 45);
  assert.deepEqual(requests, [{ url: "https://meadtools.test/api/auth/apple", body: input }]);
  await assert.rejects(client.signInWithApple({ identityToken: "apple-jwt", nonce: "short" }), /does not match/);
  assert.equal(requests.length, 1);
});

test("requests an account deletion link and reads the summary", async () => {
  const requests: { url: string; method?: string; body?: unknown }[] = [];
  const responses: unknown[] = [
    { email: "brewer@example.com", canDelete: true, premiumPaidThrough: null, hasStripeSubscription: false, hasKofiLink: false, creditBalance: 0, publicRecipeCount: 2 },
    { email: "brewer@example.com", expiresAt: "2026-12-19T20:30:00.000Z" }
  ];
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    getAccessToken: async () => "access-token",
    fetch: async (url, init) => {
      requests.push({ url, method: init.method, body: init.body ? JSON.parse(String(init.body)) : undefined });
      return { ok: true, status: 200, json: async () => responses.shift() };
    }
  });

  const summary = await client.getAccountDeletionSummary();
  const sent = await client.requestAccountDeletion({ keepPublicRecipes: true });

  assert.equal(summary.publicRecipeCount, 2);
  assert.equal(sent.email, "brewer@example.com");
  assert.deepEqual(requests, [
    { url: "https://meadtools.test/api/account/deletion", method: "GET", body: undefined },
    { url: "https://meadtools.test/api/account/deletion", method: "POST", body: { keepPublicRecipes: true } }
  ]);
});

test("registers a password account and returns its session", async () => {
  let request: { url: string; init: ApiRequestInit } | undefined;
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async (url, init) => {
      request = { url, init };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          message: "Thank you for signing up!",
          accessToken: "access-token",
          refreshToken: "refresh-token",
          role: "user",
          email: "new@example.com",
          id: 44
        })
      };
    }
  });

  const session = await client.register({ email: "new@example.com", password: "secret", public_username: "Brewer" });

  assert.equal(session.id, 44);
  assert.equal(request?.url, "https://meadtools.test/api/auth/register");
  assert.deepEqual(JSON.parse(String(request?.init.body)), { email: "new@example.com", password: "secret", public_username: "Brewer" });
});

test("rejects a registration response without the account id", async () => {
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ message: "Thank you for signing up!", accessToken: "a", refreshToken: "r", role: "user", email: "new@example.com" })
    })
  });

  await assert.rejects(client.register({ email: "new@example.com", password: "secret" }), /does not match/);
});

const recipe: RecipeDataV2Input = {
  version: 2,
  unitDefaults: { weight: "lb", volume: "gal" },
  ingredients: [
    {
      lineId: "water",
      name: "Water",
      ref: { kind: "custom" },
      category: "water",
      brix: "0",
      secondary: false,
      amounts: {
        weight: { value: "0", unit: "lb" },
        volume: { value: "1", unit: "gal" },
        basis: "volume"
      }
    }
  ],
  fg: "1",
  additives: [],
  stabilizers: {
    adding: false,
    takingPh: false,
    phReading: "3.5",
    type: "kmeta"
  },
  notes: { primary: [], secondary: [] }
};

test("posts recipe data and returns the validated derived response unchanged", async () => {
  const expected = calculateRecipeDerivedApiResponse(recipe);
  let request:
    | {
        url: string;
        init: ApiRequestInit;
      }
    | undefined;
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.example/",
    fetch: async (url, init) => {
      request = { url, init };
      return {
        ok: true,
        status: 200,
        json: async () => expected
      };
    }
  });

  const actual = await client.calculateRecipeDerived(recipe);

  assert.deepEqual(actual, expected);
  assert.deepEqual(request, {
    url: "https://meadtools.example/api/recipes/derived",
    init: {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json"
      },
      body: JSON.stringify(recipe)
    }
  });
});

test("throws a typed API error for a non-success response", async () => {
  const body = { error: "Invalid recipe data payload." };
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.example",
    fetch: async () => ({
      ok: false,
      status: 400,
      json: async () => body
    })
  });

  await assert.rejects(
    client.calculateRecipeDerived(recipe),
    (error: unknown) => {
      assert.ok(error instanceof MeadToolsApiError);
      assert.equal(error.status, 400);
      assert.equal(error.message, body.error);
      assert.deepEqual(error.body, body);
      return true;
    }
  );
});

test("resolves the current bearer token for each request", async () => {
  const expected = calculateRecipeDerivedApiResponse(recipe);
  const tokens = ["first-token", "second-token"];
  const authorizationHeaders: Array<string | undefined> = [];
  const client = createMeadToolsApiClient({
    baseUrl: "",
    getAccessToken: async () => tokens.shift(),
    fetch: async (url, init) => {
      assert.equal(url, "/api/recipes/derived");
      authorizationHeaders.push(init.headers.authorization);
      return {
        ok: true,
        status: 200,
        json: async () => expected
      };
    }
  });

  await client.calculateRecipeDerived(recipe);
  await client.calculateRecipeDerived(recipe);

  assert.deepEqual(authorizationHeaders, [
    "Bearer first-token",
    "Bearer second-token"
  ]);
});

test("reports a non-JSON error response without hiding its HTTP status", async () => {
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.example///",
    fetch: async (url) => {
      assert.equal(url, "https://meadtools.example/api/recipes/derived");
      return {
        ok: false,
        status: 502,
        json: async () => {
          throw new SyntaxError("Unexpected token");
        }
      };
    }
  });

  await assert.rejects(
    client.calculateRecipeDerived(recipe),
    (error: unknown) => {
      assert.ok(error instanceof MeadToolsApiError);
      assert.equal(error.status, 502);
      assert.equal(
        error.message,
        "MeadTools API request failed with status 502"
      );
      assert.equal(error.body, undefined);
      return true;
    }
  );
});

test("rejects an invalid response instead of returning untrusted data", async () => {
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.example",
    fetch: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ recipeData: recipe })
    })
  });

  await assert.rejects(
    client.calculateRecipeDerived(recipe),
    MeadToolsContractError
  );
});

test("rejects invalid recipe data before calling the transport", async () => {
  let called = false;
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.example",
    fetch: async () => {
      called = true;
      throw new Error("transport should not be called");
    }
  });
  const invalidRecipe = { ...recipe, version: 1 };

  await assert.rejects(
    client.calculateRecipeDerived(
      invalidRecipe as unknown as RecipeDataV2Input
    ),
    MeadToolsContractError
  );
  assert.equal(called, false);
});

test("reads the existing inventory context, finished meads, and locations for a bottling review", async () => {
  const requests: Array<{ url: string; init: ApiRequestInit }> = [];
  const context = { can_manage: false, tracked_entry_ids: [], usages: [], vessel_events: [] };
  const meads = { can_manage: false, meads: [] };
  const organization = { can_manage: false, labels: [], locations: [], stock: [], assignments: [] };
  const responses = [context, meads, organization, { can_manage: true }];
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    getAccessToken: () => "test-access",
    fetch: async (url, init) => {
      requests.push({ url, init });
      return { ok: true, status: 200, json: async () => responses.shift() };
    }
  });
  assert.deepEqual((await client.getBrewInventory("test/brew")).bottlings, []);
  assert.deepEqual(await client.getFinishedMeads(), meads);
  assert.deepEqual((await client.getInventoryOrganization()).locations, []);
  await assert.rejects(() => client.getBrewInventory("test/brew"), MeadToolsContractError);
  assert.deepEqual(requests.slice(0, 3).map(({ url, init }) => [new URL(url).pathname, init.method, init.headers.authorization]), [
    ["/api/brews/test%2Fbrew/inventory", "GET", "Bearer test-access"],
    ["/api/account/inventory/meads", "GET", "Bearer test-access"],
    ["/api/account/inventory/organization", "GET", "Bearer test-access"]
  ]);
});

test("reads the public catalogs the calculators use and validates each list", async () => {
  const bodies: Record<string, unknown> = {
    "https://meadtools.test/api/yeasts": [
      { id: 1, brand: "Lalvin", name: "71B", nitrogen_requirement: "Low", tolerance: "14", low_temp: "59", high_temp: "86" }
    ],
    "https://meadtools.test/api/ingredients": [
      { id: 7, name: "Honey", sugar_content: "79.6", water_content: "15.5", category: "sugar" }
    ],
    "https://meadtools.test/api/nutrient-presets": [
      { id: "0f6c1d0e-6a53-4a5e-9d0e-6f0f2c1b7a11", name: "Fermaid O", yan_ppm_per_gpl: 40, max_gpl: null, organic_multiplier: true }
    ]
  };
  const requests: string[] = [];
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async (url, init) => {
      requests.push(`${init.method} ${url}`);
      return { ok: true, status: 200, json: async () => bodies[url] };
    }
  });

  assert.equal((await client.listYeasts())[0].name, "71B");
  assert.equal((await client.listIngredients())[0].sugar_content, "79.6");
  assert.equal((await client.listNutrientPresets())[0].max_gpl, null);
  assert.deepEqual(requests, [
    "GET https://meadtools.test/api/yeasts",
    "GET https://meadtools.test/api/ingredients",
    "GET https://meadtools.test/api/nutrient-presets"
  ]);

  bodies["https://meadtools.test/api/yeasts"] = { error: "not a list" };
  await assert.rejects(client.listYeasts(), MeadToolsContractError);
});

test("starts a brew from a recipe and validates the created brew", async () => {
  const created = {
    id: "2b1f0a52-7c1e-4a43-9d6c-5d8e0f2a9b11",
    name: "January batch",
    start_date: "2026-11-21T02:27:00.561Z",
    end_date: null,
    stage: "PLANNED",
    batch_number: 2,
    current_volume_liters: null,
    requested_email_alerts: false,
    gravity_unit_preference: "SG",
    public: false,
    latest_gravity: null,
    cover_image_id: null,
    recipe_id: 4,
    recipe_name: "Mead Wiki Simple Trad Metric",
    recipe_private: false,
    entry_count: 0
  };
  const requests: Array<{ url: string; method: string; body: unknown }> = [];
  let responseBody: unknown = { brew: created };
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async (url, init) => {
      requests.push({
        url,
        method: init.method,
        body: init.body ? JSON.parse(init.body) : undefined
      });
      return { ok: true, status: 201, json: async () => responseBody };
    }
  });

  assert.deepEqual(
    await client.createBrew({ recipe_id: 4, name: "January batch" }),
    created
  );
  assert.deepEqual(requests, [
    {
      url: "https://meadtools.test/api/brews",
      method: "POST",
      body: { recipe_id: 4, name: "January batch" }
    }
  ]);

  await assert.rejects(
    client.createBrew({ recipe_id: "4" } as never),
    MeadToolsContractError
  );
  assert.equal(requests.length, 1);

  responseBody = { brew: { id: created.id } };
  await assert.rejects(
    client.createBrew({ recipe_id: 4 }),
    MeadToolsContractError
  );
});

test("saves new recipes and recipe changes as given, returning the stored plan", async () => {
  // A stored plan the contract would normalize: numeric YAN contributions.
  const storedPlan = JSON.parse(
    readFileSync(new URL("./fixtures/stored-recipe-plan.json", import.meta.url), "utf8")
  );
  const record = {
    id: 7,
    user_id: 2,
    name: "Plain Traditional",
    recipeData: "",
    yanFromSource: null,
    yanContribution: "",
    nutrientData: "",
    advanced: false,
    nuteInfo: null,
    primaryNotes: [],
    secondaryNotes: [],
    dataV2: storedPlan,
    version: 2,
    private: true,
    lastActivityEmailAt: null,
    activityEmailsEnabled: false,
    cover_image_id: null
  };
  const requests: Array<{ url: string; method: string; body: unknown }> = [];
  let responseBody: unknown = { recipe: record };
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async (url, init) => {
      requests.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined });
      return { ok: true, status: 201, json: async () => responseBody };
    }
  });

  const created = await client.createRecipe({ name: "Plain Traditional", dataV2: storedPlan, private: true });
  assert.equal(created.id, 7);
  assert.deepEqual(created.dataV2, storedPlan);
  // Sent exactly as given, not as the contract would normalize it.
  assert.deepEqual(requests[0], {
    url: "https://meadtools.test/api/recipes",
    method: "POST",
    body: { name: "Plain Traditional", dataV2: storedPlan, private: true }
  });

  responseBody = { ...record, name: "Renamed" };
  const updated = await client.updateRecipe(7, { name: "Renamed", dataV2: recipe });
  assert.equal(updated.name, "Renamed");
  assert.deepEqual(updated.dataV2, storedPlan);
  assert.deepEqual(requests[1], {
    url: "https://meadtools.test/api/recipes/7",
    method: "PATCH",
    body: { name: "Renamed", dataV2: recipe }
  });

  // Bad input never reaches the server.
  await assert.rejects(client.createRecipe({ name: "No plan" } as never), MeadToolsContractError);
  await assert.rejects(client.updateRecipe(7, { private: "yes" } as never), MeadToolsContractError);
  assert.equal(requests.length, 2);

  responseBody = { recipe: { id: 7 } };
  await assert.rejects(client.createRecipe({ name: "x", dataV2: recipe }), MeadToolsContractError);
  responseBody = { id: 7 };
  await assert.rejects(client.updateRecipe(7, { name: "x" }), MeadToolsContractError);
});

test("opens an MCP recipe draft by its ID and checks the handoff format", async () => {
  const draft = {
    version: 1,
    name: "Simple traditional",
    recipeData: recipe,
    warnings: ["Check the honey's sugar content."],
    assumptions: ["Water fills the batch."]
  };
  const draftId = "6f1c2a10-1d2b-4c3d-8e4f-5a6b7c8d9e0f";
  const requests: Array<{ url: string; method: string; body: unknown }> = [];
  let response: { ok: boolean; status: number; body: unknown } = { ok: true, status: 200, body: draft };
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async (url, init) => {
      requests.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined });
      return { ok: response.ok, status: response.status, json: async () => response.body };
    }
  });

  assert.deepEqual(await client.openRecipeDraft(draftId), draft);
  assert.deepEqual(requests, [{ url: "https://meadtools.test/mcp/draft", method: "POST", body: draftId }]);

  // Expired, unknown and other accounts' drafts.
  response = { ok: false, status: 404, body: { error: "Draft unavailable." } };
  await assert.rejects(
    client.openRecipeDraft(draftId),
    (error: unknown) => error instanceof MeadToolsApiError && error.status === 404
  );

  response = { ok: true, status: 200, body: { ...draft, version: 2 } };
  await assert.rejects(client.openRecipeDraft(draftId), MeadToolsContractError);
  response = { ok: true, status: 200, body: { ...draft, extra: true } };
  await assert.rejects(client.openRecipeDraft(draftId), MeadToolsContractError);
});

test("updates brew settings and validates the request and response", async () => {
  const updated = {
    id: "2b1f0a52-7c1e-4a43-9d6c-5d8e0f2a9b11",
    name: "Spring batch",
    start_date: "2026-03-01T12:00:00.000Z",
    end_date: null,
    stage: "PLANNED",
    batch_number: 3,
    current_volume_liters: null,
    requested_email_alerts: true,
    gravity_unit_preference: "SG",
    public: false,
    latest_gravity: null,
    cover_image_id: null,
    recipe_id: 2,
    recipe_name: "Key Lime Pie",
    recipe_private: false
  };
  const requests: Array<{ url: string; method: string; body: unknown }> = [];
  let responseBody: unknown = updated;
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async (url, init) => {
      requests.push({
        url,
        method: init.method,
        body: init.body ? JSON.parse(init.body) : undefined
      });
      return { ok: true, status: 200, json: async () => responseBody };
    }
  });

  const input = {
    name: "Spring batch",
    batch_number: 3,
    start_date: "2026-03-01T12:00:00.000Z",
    requested_email_alerts: true
  };
  assert.deepEqual(await client.updateBrew("brew/1", input), updated);
  assert.deepEqual(requests, [
    { url: "https://meadtools.test/api/brews/brew%2F1", method: "PATCH", body: input }
  ]);

  await client.updateBrew("brew-1", { batch_number: null });
  assert.deepEqual(requests[1].body, { batch_number: null });

  for (const invalid of [{ batch_number: 0 }, { batch_number: 1.5 }, { start_date: "March" }]) {
    await assert.rejects(client.updateBrew("brew-1", invalid as never), MeadToolsContractError);
  }
  assert.equal(requests.length, 2);

  responseBody = { id: updated.id };
  await assert.rejects(client.updateBrew("brew-1", { public: true }), MeadToolsContractError);
});

test("reads a recipe and deletes a brew through the shared contract", async () => {
  const recipe = {
    id: 2,
    user_id: 2,
    name: "Key Lime Pie",
    recipeData: "[]",
    yanFromSource: null,
    yanContribution: "[]",
    nutrientData: "{}",
    advanced: false,
    nuteInfo: null,
    primaryNotes: [],
    secondaryNotes: [],
    dataV2: null,
    version: 2,
    private: false,
    lastActivityEmailAt: null,
    activityEmailsEnabled: true,
    users: { public_username: "MeadTools User", active: true },
    ratings: [],
    public_username: "MeadTools User",
    averageRating: 4
  };
  const bodies: Record<string, unknown> = {
    "GET https://meadtools.test/api/recipes/2": { recipe },
    "DELETE https://meadtools.test/api/brews/brew%2F1": { message: "Brew deleted successfully." }
  };
  const requests: string[] = [];
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async (url, init) => {
      requests.push(`${init.method} ${url}`);
      return { ok: true, status: 200, json: async () => bodies[`${init.method} ${url}`] };
    }
  });

  assert.equal((await client.getRecipe(2)).name, "Key Lime Pie");

  assert.deepEqual(await client.deleteBrew("brew/1"), { message: "Brew deleted successfully." });
  assert.deepEqual(requests, [
    "GET https://meadtools.test/api/recipes/2",
    "DELETE https://meadtools.test/api/brews/brew%2F1"
  ]);

  // The plan comes back as stored. The contract parse would turn the seeded
  // recipe's numeric YAN contributions into strings, which never matches a
  // brew snapshot of the same plan.
  const storedPlan = JSON.parse(
    readFileSync(new URL("./fixtures/stored-recipe-plan.json", import.meta.url), "utf8")
  );
  bodies["GET https://meadtools.test/api/recipes/2"] = { recipe: { ...recipe, dataV2: storedPlan } };
  assert.deepEqual((await client.getRecipe(2)).dataV2, storedPlan);
  assert.notDeepEqual(
    getRecipeResponseSchema.parse({ recipe: { ...recipe, dataV2: storedPlan } }).recipe.dataV2,
    storedPlan
  );

  bodies["GET https://meadtools.test/api/recipes/2"] = { recipe: { id: 2 } };
  await assert.rejects(client.getRecipe(2), MeadToolsContractError);
  bodies["DELETE https://meadtools.test/api/brews/brew%2F1"] = { message: "ok" };
  await assert.rejects(client.deleteBrew("brew/1"), MeadToolsContractError);
});

test("reads recipe covers and temporary photo access through authenticated endpoints", async () => {
  const imageId = "20000000-0000-4000-8000-000000000001";
  const image = {
    id: imageId,
    caption: "Recipe cover",
    entry_id: null,
    entry_title: null,
    entry_datetime: null,
    entry_hidden: false,
    width: 800,
    height: 450,
    size_bytes: 1200,
    created_at: "2026-11-25T00:00:00.000Z"
  };
  const access = {
    url: "https://storage.example.test/cover.webp",
    expires_at: "2026-11-25T00:01:00.000Z"
  };
  const paths: string[] = [];
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    getAccessToken: () => "test-token",
    fetch: async (url, init) => {
      assert.equal(init.headers.authorization, "Bearer test-token");
      assert.equal(init.method, "GET");
      const path = new URL(url).pathname + new URL(url).search;
      paths.push(path);
      const body = path.startsWith("/api/recipes/7/cover")
        ? { image, can_set: false }
        : path === "/api/recipes/8/cover"
          ? { image: null, can_set: false }
          : access;
      return { ok: true, status: 200, json: async () => body };
    }
  });

  assert.deepEqual(await client.getRecipeCover(7), image);
  assert.equal(await client.getRecipeCover(8), null);
  assert.deepEqual(await client.getRecipeImageAccess(7, imageId), access);
  assert.deepEqual(await client.getRecipeCover(7, { public: true }), image);
  assert.deepEqual(await client.getRecipeImageAccess(7, imageId, { public: true, variant: "thumbnail" }), access);
  assert.deepEqual(paths, [
    "/api/recipes/7/cover",
    "/api/recipes/8/cover",
    `/api/recipes/7/images/${imageId}`,
    "/api/recipes/7/cover?public=true",
    `/api/recipes/7/images/${imageId}?public=true&variant=thumbnail`
  ]);
});

test("lists public recipes a page at a time with an optional search", async () => {
  const recipe = {
    id: 12,
    user_id: 3,
    name: "Shared Traditional",
    recipeData: "",
    yanFromSource: null,
    yanContribution: "",
    nutrientData: "",
    advanced: false,
    nuteInfo: null,
    primaryNotes: [],
    secondaryNotes: [],
    dataV2: null,
    version: 2,
    private: false,
    lastActivityEmailAt: null,
    activityEmailsEnabled: false,
    cover_image_id: null,
    users: { public_username: "brewer", active: true },
    public_username: "brewer",
    averageRating: 4.5,
    numberOfRatings: 2
  };
  const page = { recipes: [recipe], totalCount: 21, totalPages: 3, page: 2, limit: 10 };
  const urls: string[] = [];
  let body: unknown = page;
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async (url, init) => {
      assert.equal(init.method, "GET");
      urls.push(url);
      return { ok: true, status: 200, json: async () => body };
    }
  });

  assert.deepEqual(await client.listPublicRecipes({ page: 2, limit: 10, query: "  mel & co  " }), page);
  await client.listPublicRecipes({ query: "   " });
  await client.listPublicRecipes();
  assert.deepEqual(urls, [
    "https://meadtools.test/api/recipes/public?page=2&limit=10&query=mel+%26+co",
    "https://meadtools.test/api/recipes/public",
    "https://meadtools.test/api/recipes/public"
  ]);

  // Older servers omit the cover id.
  const { cover_image_id: _omitted, ...withoutCover } = recipe;
  body = { ...page, recipes: [withoutCover] };
  assert.equal((await client.listPublicRecipes()).recipes[0]?.cover_image_id, undefined);

  body = { recipes: [{ id: 12 }], totalCount: 1, totalPages: 1, page: 1, limit: 10 };
  await assert.rejects(client.listPublicRecipes(), MeadToolsContractError);
});

test("uses the signed-in recipe cost estimate and rejects a public summary response", async () => {
  const estimate = {
    basis: "recipe_estimate",
    totals: [{ currency: "USD", amount: 8.75 }],
    complete: false,
    mixed_currencies: false,
    per_liter: 2.5,
    volume_liters: 3.5,
    lines: [],
    short_lines: 0,
    excluded_lines: 0,
    missing: { unpriced: 0, unmatched: 1, ambiguous: 0, incompatible: 0 }
  };
  const payloads = [
    { can_manage: true, share_cost_summary: false, estimate },
    { can_manage: false, share_cost_summary: false, estimate },
    { summary: null }
  ];
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    getAccessToken: () => "test-token",
    fetch: async (url, init) => {
      assert.equal(url, "https://meadtools.test/api/recipes/42/costs");
      assert.equal(init.method, "GET");
      assert.equal(init.headers.authorization, "Bearer test-token");
      return { ok: true, status: 200, json: async () => payloads.shift() };
    }
  });

  assert.deepEqual(await client.getRecipeCosts(42), {
    can_manage: true,
    share_cost_summary: false,
    estimate
  });
  assert.equal((await client.getRecipeCosts(42)).can_manage, false);
  await assert.rejects(() => client.getRecipeCosts(42), MeadToolsContractError);
});

test("downloads a saved recipe PDF with owner authentication and validates the filename", async () => {
  const base64 = Buffer.from("%PDF-1.3\n").toString("base64");
  const payloads = [
    { filename: "key-lime-pie.pdf", base64 },
    { filename: "../key-lime-pie.pdf", base64 }
  ];
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    getAccessToken: () => "test-token",
    fetch: async (url, init) => {
      assert.equal(url, "https://meadtools.test/api/recipes/42/pdf?locale=de");
      assert.equal(init.method, "GET");
      assert.equal(init.headers.authorization, "Bearer test-token");
      return { ok: true, status: 200, json: async () => payloads.shift() };
    }
  });
  assert.deepEqual(await client.getRecipePdf(42, "de"), { filename: "key-lime-pie.pdf", base64 });
  await assert.rejects(() => client.getRecipePdf(42, "de"), MeadToolsContractError);
});

test("brew images: list, upload with a stable operation ID, access, remove and cover", async () => {
  const brewId = "11111111-1111-4111-8111-111111111111";
  const imageId = "22222222-2222-4222-8222-222222222222";
  const operationId = "33333333-3333-4333-8333-333333333333";
  const image = {
    id: imageId, caption: "", entry_id: null, entry_title: null, entry_datetime: null, entry_hidden: false,
    width: 1200, height: 900, size_bytes: 180000, created_at: "2026-11-28T00:00:00.000Z"
  };
  const calls: Array<{ method: string; path: string; body?: unknown }> = [];
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    getAccessToken: () => "test-token",
    fetch: async (url, init) => {
      const path = new URL(url).pathname + new URL(url).search;
      calls.push({ method: init.method ?? "GET", path, body: init.body ? JSON.parse(String(init.body)) : undefined });
      const body =
        path === `/api/brews/${brewId}/images` && init.method === "GET"
          ? { images: [image], can_upload: true, used_bytes: 180000, allowance_bytes: 262144000 }
          : path === `/api/brews/${brewId}/images` ? { image }
            : path.startsWith(`/api/brews/${brewId}/images/${imageId}?`) ? { url: "https://storage.example.test/a.webp", expires_at: "2026-11-28T00:01:00.000Z" }
              : path === `/api/brews/${brewId}/images/${imageId}` ? { removed: true }
                : { image: init.method === "PATCH" && JSON.parse(String(init.body)).image_id === null ? null : image, can_set: true };
      return { ok: true, status: init.method === "POST" ? 201 : 200, json: async () => body };
    }
  });

  assert.equal((await client.listBrewImages(brewId)).images.length, 1);
  const upload = { operation_id: operationId, content_type: "image/webp" as const, base64: "AAAA", caption: "", set_as_cover: true };
  assert.deepEqual(await client.uploadBrewImage(brewId, upload), image);
  assert.equal((await client.getBrewImageAccess(brewId, imageId, "thumbnail")).url, "https://storage.example.test/a.webp");
  assert.deepEqual(await client.deleteBrewImage(brewId, imageId), { removed: true });
  assert.deepEqual((await client.getBrewCover(brewId)).image, image);
  assert.equal((await client.setBrewCover(brewId, null)).image, null);
  assert.deepEqual(calls.map((call) => `${call.method} ${call.path}`), [
    `GET /api/brews/${brewId}/images`,
    `POST /api/brews/${brewId}/images`,
    `GET /api/brews/${brewId}/images/${imageId}?variant=thumbnail`,
    `DELETE /api/brews/${brewId}/images/${imageId}`,
    `GET /api/brews/${brewId}/cover`,
    `PATCH /api/brews/${brewId}/cover`
  ]);
  assert.deepEqual(calls[1].body, upload);
  assert.deepEqual(calls[5].body, { image_id: null });

  // A bad upload body never reaches the network.
  await assert.rejects(client.uploadBrewImage(brewId, { ...upload, base64: "not base64!" }));
  assert.equal(calls.length, 6);
});

test("public brew photos, cover and access read with public=true", async () => {
  const brewId = "11111111-1111-4111-8111-111111111111";
  const imageId = "22222222-2222-4222-8222-222222222222";
  const image = {
    id: imageId, caption: "Day 3", entry_id: null, entry_title: null, entry_datetime: null, entry_hidden: false,
    width: 1200, height: 900, size_bytes: 180000, created_at: "2026-11-28T00:00:00.000Z"
  };
  const paths: string[] = [];
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async (url) => {
      const path = new URL(url).pathname + new URL(url).search;
      paths.push(path);
      const body = path.includes("/cover")
        ? { image, can_set: false }
        : path.includes(`/images/${imageId}`)
          ? { url: "https://storage.example.test/a.webp", expires_at: "2026-11-28T00:01:00.000Z" }
          : { images: [image], can_upload: false, used_bytes: 0, allowance_bytes: 262144000 };
      return { ok: true, status: 200, json: async () => body };
    }
  });

  assert.deepEqual((await client.listBrewImages(brewId, { public: true })).images, [image]);
  assert.deepEqual((await client.getBrewCover(brewId, { public: true })).image, image);
  await client.getBrewImageAccess(brewId, imageId, "thumbnail", { public: true });
  await client.getBrewImageAccess(brewId, imageId, "image", { public: true });
  assert.deepEqual(paths, [
    `/api/brews/${brewId}/images?public=true`,
    `/api/brews/${brewId}/cover?public=true`,
    `/api/brews/${brewId}/images/${imageId}?public=true&variant=thumbnail`,
    `/api/brews/${brewId}/images/${imageId}?public=true&variant=image`
  ]);
});

test("lists a public recipe's public brews and reads one read-only", async () => {
  const brewId = "44444444-4444-4444-8444-444444444444";
  const listItem = {
    id: brewId, name: "First Mead", start_date: "2026-01-02T00:00:00.000Z", end_date: null, stage: "PRIMARY",
    batch_number: 1, current_volume_liters: 18.9, gravity_unit_preference: "SG", public: true,
    recipe_id: 42, recipe_name: "Traditional", entry_count: 1, latest_gravity: 1.05, cover_image_id: null,
    owner: { displayName: "brewer" }
  };
  const entry = {
    id: "55555555-5555-4555-8555-555555555555", datetime: "2026-01-03T00:00:00.000Z", type: "GRAVITY",
    title: null, note: null, gravity: 1.05, temperature: null, temp_units: null, data: null
  };
  const detail = {
    ...listItem, recipe_snapshot: null, entries: [entry], entries_by_stage: [{ stage: "PRIMARY", entries: [entry] }],
    logs: [{ datetime: "2026-01-03T01:00:00.000Z", temperature: 20, temp_units: "C", battery: null, gravity: 1.049, calculated_gravity: null }]
  };
  const bodies: unknown[] = [{ brews: [listItem] }, { brews: [] }, { brew: detail }, { brews: [{ id: brewId }] }, { brew: { ...detail, logs: "none" } }];
  const paths: string[] = [];
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async (url, init) => {
      assert.equal(init.method, "GET");
      paths.push(new URL(url).pathname);
      return { ok: true, status: 200, json: async () => bodies.shift() };
    }
  });

  assert.deepEqual(await client.listPublicRecipeBrews(42), [listItem]);
  // A private recipe lists no brews.
  assert.deepEqual(await client.listPublicRecipeBrews(43), []);
  assert.deepEqual(await client.getPublicRecipeBrew(42, brewId), detail);
  await assert.rejects(client.listPublicRecipeBrews(42), MeadToolsContractError);
  await assert.rejects(client.getPublicRecipeBrew(42, brewId), MeadToolsContractError);
  assert.deepEqual(paths, [
    "/api/recipes/42/brews",
    "/api/recipes/43/brews",
    `/api/recipes/42/brews/${brewId}`,
    "/api/recipes/42/brews",
    `/api/recipes/42/brews/${brewId}`
  ]);
});

test("brew image errors keep the server's error code", async () => {
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async () => ({ ok: false, status: 403, json: async () => ({ error: "Premium required", code: "PREMIUM_REQUIRED" }) })
  });
  await assert.rejects(
    client.uploadBrewImage("11111111-1111-4111-8111-111111111111", {
      operation_id: "33333333-3333-4333-8333-333333333333", content_type: "image/webp", base64: "AAAA", caption: ""
    }),
    (error: unknown) => error instanceof MeadToolsApiError && error.status === 403 && (error.body as { code?: string }).code === "PREMIUM_REQUIRED"
  );
});

test("reads, posts, edits and deletes recipe comments on the comment routes", async () => {
  const calls: Array<{ method?: string; url: string; body: unknown }> = [];
  const row = {
    id: "c1", recipe_id: 42, user_id: 3, parent_id: null, comment: "Nice", created_at: "2026-12-06T10:00:00.000Z",
    updated_at: "2026-12-06T10:00:00.000Z", deleted_at: null, reply_count: 1,
    author: { public_username: "brewer", avatarUrl: null, active: true }
  };
  const saved = { id: "c2", recipe_id: 42, user_id: 3, parent_id: "c1", comment: "Thanks", created_at: "2026-12-06T11:00:00.000Z", updated_at: "2026-12-06T11:00:00.000Z" };
  const bodies: unknown[] = [
    { data: [row], nextCursor: "c9", totalCount: 30 },
    { data: [], nextCursor: null, totalCount: 0 },
    { comment: saved },
    { comment: { ...saved, comment: "Thanks!" } },
    { deleted: { id: "c2", deleted_at: "2026-12-06T12:00:00.000Z" } },
    { data: [{ ...row, reply_count: "1" }], nextCursor: null, totalCount: 1 }
  ];
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async (url, init) => {
      const parsed = new URL(url);
      calls.push({ method: init.method, url: parsed.pathname + parsed.search, body: init.body ? JSON.parse(String(init.body)) : undefined });
      return { ok: true, status: 200, json: async () => bodies.shift() };
    }
  });

  assert.equal((await client.listRecipeComments(42, { limit: 20, order: "desc" })).nextCursor, "c9");
  await client.listRecipeCommentReplies(42, "c1", { cursor: "c5" });
  assert.deepEqual(await client.createRecipeComment(42, { comment: "Thanks", parentId: "c1" }), saved);
  assert.equal((await client.updateRecipeComment("c2", "Thanks!")).comment, "Thanks!");
  assert.deepEqual(await client.deleteRecipeComment("c2"), { id: "c2", deleted_at: "2026-12-06T12:00:00.000Z" });
  await assert.rejects(client.listRecipeComments(42), MeadToolsContractError);
  assert.deepEqual(calls, [
    { method: "GET", url: "/api/recipes/42/comments/roots?limit=20&order=desc", body: undefined },
    { method: "GET", url: "/api/recipes/42/comments/c1/replies?cursor=c5", body: undefined },
    { method: "POST", url: "/api/recipes/42/comments", body: { comment: "Thanks", parent_id: "c1" } },
    { method: "PATCH", url: "/api/comments/c2", body: { comment: "Thanks!" } },
    { method: "DELETE", url: "/api/comments/c2", body: undefined },
    { method: "GET", url: "/api/recipes/42/comments/roots", body: undefined }
  ]);
});

test("rates a recipe 1 to 5 mugs and returns its new average and count", async () => {
  const calls: Array<{ method?: string; path: string; body: unknown }> = [];
  const bodies: unknown[] = [
    { rating: { recipe_id: 42, averageRating: 4.5, numberOfRatings: 2, userRating: 5 } },
    { rating: { recipe_id: 42, averageRating: "4.5" } }
  ];
  const client = createMeadToolsApiClient({
    baseUrl: "https://meadtools.test",
    fetch: async (url, init) => {
      calls.push({ method: init.method, path: new URL(url).pathname, body: JSON.parse(String(init.body)) });
      return { ok: true, status: 201, json: async () => bodies.shift() };
    }
  });

  assert.deepEqual(await client.rateRecipe(42, 5), { recipe_id: 42, averageRating: 4.5, numberOfRatings: 2, userRating: 5 });
  await assert.rejects(client.rateRecipe(42, 4), MeadToolsContractError);
  // Only whole mugs from 1 to 5 reach the server.
  for (const rating of [0, 6, 2.5, Number.NaN]) {
    await assert.rejects(client.rateRecipe(42, rating), RangeError);
  }
  assert.deepEqual(calls, [
    { method: "POST", path: "/api/recipes/42/ratings", body: { rating: 5 } },
    { method: "POST", path: "/api/recipes/42/ratings", body: { rating: 4 } }
  ]);
});
