import assert from "node:assert/strict";
import test from "node:test";

import { MeadToolsApiError, MeadToolsContractError } from "@meadtools/api-client";
import { buildRecipeDraft } from "@meadtools/recipe-workflows";
import { decodeDraftHandoff, encodeDraftHandoff } from "@meadtools/recipe-workflows/draft-handoff";

import { ConnectionError } from "../src/api/errors";
import { redirectSystemPath } from "../src/app/+native-intent";
import { openedRecipeDraft, recipeDraftFailure } from "../src/recipes/open-recipe-draft";
import { checkedDraftLink, parseRecipeDraftLink, recipeDraftKey } from "../src/recipes/recipe-draft-link";
import { createRecipeDraftStore } from "../src/recipes/recipe-draft-store";
import { ACCOUNT_A, ACCOUNT_B, createMemoryFileSystem } from "./support/outbox-fakes";

const MCP_ID = "6f1c2a10-1d2b-4c3d-8e4f-5a6b7c8d9e0f";

function draftHandoff() {
  const result = buildRecipeDraft({
    batchVolume: { value: 1, unit: "gal" },
    targetAbv: 10,
    fermentationFinalGravity: 0.999,
    ingredients: [{ name: "Honey", role: "adjustable_fermentable" }],
    allowWaterFill: true,
    nutrients: {
      enabled: true,
      yeastBrand: "Lalvin",
      yeastStrain: "71B",
      nitrogenRequirement: "Medium",
      schedule: "tosna",
      numberOfAdditions: 4,
      goFermType: "Go-Ferm"
    },
    stabilizers: { enabled: false }
  });
  if (result.status !== "recipe") throw new Error("Invalid fixture");
  return {
    version: 1 as const,
    name: "One gallon traditional",
    recipeData: result.recipeData,
    warnings: result.warnings,
    assumptions: result.assumptions
  };
}

test("draft links from the website and the app are recognised", () => {
  const token = encodeDraftHandoff(draftHandoff());
  for (const url of [
    `https://meadtools.com/recipe-draft#mcp-${MCP_ID}`,
    `https://meadtools.com/de/recipe-draft#mcp-${MCP_ID}`,
    `meadtools://recipe-draft#mcp-${MCP_ID}`,
    `meadtools:///recipe-draft#mcp-${MCP_ID}`,
    `com.meadtools.mobile://recipe-draft#mcp-${MCP_ID}`
  ]) {
    assert.deepEqual(parseRecipeDraftLink(url), { kind: "mcp", id: MCP_ID }, url);
  }
  assert.deepEqual(parseRecipeDraftLink(`meadtools://recipe-draft#${token}`), { kind: "token", token });

  // Draft pages whose draft part cannot be a draft.
  for (const url of [
    "meadtools://recipe-draft",
    "meadtools://recipe-draft#mcp-not-an-id",
    "meadtools://recipe-draft#has spaces",
    `meadtools://recipe-draft#${"a".repeat(24001)}`
  ]) {
    assert.deepEqual(parseRecipeDraftLink(url), { kind: "invalid" }, url);
  }

  // Not draft links.
  for (const url of [
    "meadtools://recipes/12",
    "https://meadtools.com/recipes/recipe-draft#x",
    "https://meadtools.com/en/x/recipe-draft#x",
    "exp+mobile://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081",
    "/recipes/builder",
    "not a url"
  ]) {
    assert.equal(parseRecipeDraftLink(url), null, url);
  }
});

test("draft links open the draft screen and other links open as usual", () => {
  const token = encodeDraftHandoff(draftHandoff());
  assert.equal(
    redirectSystemPath({ path: `meadtools://recipe-draft#mcp-${MCP_ID}`, initial: true }),
    `/recipes/draft?mcp=${MCP_ID}`
  );
  assert.equal(
    redirectSystemPath({ path: `https://meadtools.com/recipe-draft#${token}`, initial: false }),
    `/recipes/draft?token=${token}`
  );
  assert.equal(redirectSystemPath({ path: "meadtools://recipe-draft#bad id", initial: false }), "/recipes/draft?invalid=1");
  assert.equal(redirectSystemPath({ path: "meadtools://brews/abc", initial: true }), "meadtools://brews/abc");

  // The screen checks its parameters again.
  assert.deepEqual(checkedDraftLink({ mcp: MCP_ID }), { kind: "mcp", id: MCP_ID });
  assert.deepEqual(checkedDraftLink({ mcp: "x" }), { kind: "invalid" });
  assert.deepEqual(checkedDraftLink({ token }), { kind: "token", token });
  assert.deepEqual(checkedDraftLink({}), { kind: "invalid" });
});

test("each draft link keeps its edits in its own place", async () => {
  const digest = async (text: string) => `${text.length.toString(16).padStart(8, "0")}${"ab".repeat(30)}`;
  assert.equal(await recipeDraftKey({ kind: "mcp", id: MCP_ID }, digest), `mcp-${MCP_ID}`);
  const key = await recipeDraftKey({ kind: "token", token: "abc" }, digest);
  assert.match(key, /^link-[0-9a-f]{40}$/);
});

test("an opened draft keeps its recipe, warnings, assumptions and advanced flag", () => {
  const handoff = decodeDraftHandoff(encodeDraftHandoff(draftHandoff()));
  const { nutrients: _nutrients, ...withoutNutrients } = handoff.recipeData;
  const opened = openedRecipeDraft({
    ...handoff,
    recipeData: { ...withoutNutrients, flags: { advanced: true } }
  });
  assert.equal(opened.details.name, "One gallon traditional");
  assert.deepEqual(opened.details.warnings, handoff.warnings);
  assert.deepEqual(opened.details.assumptions, handoff.assumptions);
  assert.equal(opened.details.advanced, true);
  assert.deepEqual(opened.data.ingredients, handoff.recipeData.ingredients);
  assert.equal(opened.data.nutrients?.version, 2, "missing nutrients start empty, as on the web");
  assert.equal(openedRecipeDraft(handoff).details.advanced, undefined);
});

test("a draft that does not open says why", () => {
  assert.equal(recipeDraftFailure(new ConnectionError(new TypeError("Network request failed"))), "offline");
  assert.equal(recipeDraftFailure(new MeadToolsApiError(401, { error: "Sign in to open this draft." })), "session");
  assert.equal(recipeDraftFailure(new MeadToolsApiError(404, { error: "Draft unavailable." })), "unavailable");
  assert.equal(recipeDraftFailure(new MeadToolsApiError(500, { error: "Draft unavailable." })), "failed");
  assert.equal(recipeDraftFailure(new MeadToolsContractError("bad", {})), "invalid");
  assert.throws(() => decodeDraftHandoff("bm90IGpzb24"));
  let decodeError: unknown;
  try {
    decodeDraftHandoff("bm90IGpzb24");
  } catch (error) {
    decodeError = error;
  }
  assert.equal(recipeDraftFailure(decodeError), "invalid");
});

test("opened drafts are kept per account and draft, apart from other drafts", async () => {
  const { fileSystem, files } = createMemoryFileSystem();
  const store = createRecipeDraftStore(fileSystem);
  const opened = openedRecipeDraft(decodeDraftHandoff(encodeDraftHandoff(draftHandoff())));
  const key = `mcp-${MCP_ID}`;
  await store.writeDraft(ACCOUNT_A, key, opened);

  assert.deepEqual([...files.keys()], [`v1/user-7-https_preview_meadtools_example/draft-${key}.json`]);
  assert.deepEqual(await store.readDraft(ACCOUNT_A, key), opened);
  assert.equal(await store.readDraft(ACCOUNT_B, key), null, "another account never sees it");
  assert.equal(await store.read(ACCOUNT_A), null, "the brewer's own draft is separate");
  await assert.rejects(store.readDraft(ACCOUNT_A, "../builder"), /Invalid recipe draft key/);

  await store.clearDraft(ACCOUNT_A, key);
  assert.equal(await store.readDraft(ACCOUNT_A, key), null);
});
