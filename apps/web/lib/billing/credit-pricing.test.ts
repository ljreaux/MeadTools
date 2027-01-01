import assert from "node:assert/strict";
import test from "node:test";
import { calculateProviderCostPicousd } from "@meadtools/credit-accounting";
import { initialOpenAIGpt56LunaPricing } from "./credit-pricing";
import { DEFAULT_OPENAI_MODEL } from "../ai/chat-config";

test("Luna pricing separately accounts for cached input and output", () => {
  const cost = calculateProviderCostPicousd(
    { inputTokens: 1_000_000, cachedInputTokens: 200_000, outputTokens: 1_000_000 },
    initialOpenAIGpt56LunaPricing.pricing,
  );
  assert.equal(cost, BigInt(1_364_000_000_000));
});

test("deployment migration and runtime Luna pricing use the same immutable version", async () => {
  const { readFile } = await import("node:fs/promises");
  const sql = await readFile(new URL("../../prisma/migrations/20261019000000_add_openai_gpt56_luna_credit_pricing/migration.sql", import.meta.url), "utf8");
  const values = sql.match(/VALUES\s*\(\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*(\d+),\s*(\d+),\s*(\d+),\s*'([^']+)'\s*\)/);
  assert.ok(values, "Luna migration must contain a reviewable literal price snapshot");
  const p = initialOpenAIGpt56LunaPricing;
  assert.equal(p.model, DEFAULT_OPENAI_MODEL);
  assert.deepEqual(values.slice(1), [p.provider, p.model, p.version,
    p.pricing.uncachedInputPicousdPerMillionTokens.toString(),
    p.pricing.cachedInputPicousdPerMillionTokens.toString(),
    p.pricing.outputPicousdPerMillionTokens.toString(), p.effectiveAt.toISOString()]);
  assert.match(sql, /ON CONFLICT \("provider", "model", "version"\) DO NOTHING/);
  assert.doesNotMatch(sql, /\b(?:UPDATE|DELETE|TRUNCATE)\s+"/i);
});

test("deployment build applies pricing migrations before building the application", async () => {
  const { readFile } = await import("node:fs/promises");
  const manifest = JSON.parse(await readFile(new URL("../../package.json", import.meta.url), "utf8"));
  const steps = manifest.scripts["vercel-build"].split("&&").map((step: string) => step.trim());
  assert.equal(steps[0], "npx prisma migrate deploy");
  assert.ok(steps.slice(1).some((step: string) => /run-next\.mjs build/.test(step)));
});

test("free helper pricing matches its migration and preserves hosted model selection", async () => {
  const { initialOpenAIGpt6LunaPricing: p } = await import("./credit-pricing");
  const { DEFAULT_BJCP_OPENAI_MODEL } = await import("../ai/bjcp-chat-config");
  const { readFile } = await import("node:fs/promises");
  const sql = await readFile(new URL("../../prisma/migrations/20261202220000_add_bjcp_classification_and_chat/migration.sql", import.meta.url), "utf8");
  const values = sql.match(/VALUES\s*\(\s*'openai',\s*'gpt-6-luna',\s*'([^']+)',\s*(\d+),\s*(\d+),\s*(\d+),\s*'([^']+)'\s*\)/);
  assert.ok(values);
  assert.equal(p.model, DEFAULT_BJCP_OPENAI_MODEL);
  assert.equal(DEFAULT_OPENAI_MODEL, "gpt-5.6-luna");
  assert.deepEqual(values.slice(1), [p.version, p.pricing.uncachedInputPicousdPerMillionTokens.toString(), p.pricing.cachedInputPicousdPerMillionTokens.toString(), p.pricing.outputPicousdPerMillionTokens.toString(), p.effectiveAt.toISOString()]);
  assert.equal(calculateProviderCostPicousd({ inputTokens: 1_000_000, cachedInputTokens: 200_000, outputTokens: 1_000_000 }, p.pricing), BigInt(582_000_000_000));
});

test("photo reader pricing matches its migration", async () => {
  const { initialOpenAIGpt62SolPricing: p } = await import("./credit-pricing");
  const { CHAT_PHOTO_MODEL } = await import("../ai/photo-reader");
  const { readFile } = await import("node:fs/promises");
  const sql = await readFile(new URL("../../prisma/migrations/20261222210000_add_chat_photo_usage/migration.sql", import.meta.url), "utf8");
  const values = sql.match(/VALUES\s*\(\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*(\d+),\s*(\d+),\s*(\d+),\s*'([^']+)'\s*\)/);
  assert.ok(values);
  assert.equal(p.model, CHAT_PHOTO_MODEL);
  assert.deepEqual(values.slice(1), [p.provider, p.model, p.version,
    p.pricing.uncachedInputPicousdPerMillionTokens.toString(),
    p.pricing.cachedInputPicousdPerMillionTokens.toString(),
    p.pricing.outputPicousdPerMillionTokens.toString(), p.effectiveAt.toISOString()]);
  // $2, $0.10 and $10 per million tokens.
  assert.equal(calculateProviderCostPicousd({ inputTokens: 2_000_000, cachedInputTokens: 1_000_000, outputTokens: 1_000_000 }, p.pricing), BigInt(12_100_000_000_000));
});
