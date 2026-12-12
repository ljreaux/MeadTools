import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { normalizeMcpSchema } from "./schema-portability";

test("tuple items: false becomes an equivalent object schema", () => {
  const schema = z.toJSONSchema(
    z.object({ content: z.tuple([z.string(), z.string()]) }),
    { io: "input" },
  ) as Record<string, any>;
  assert.equal(schema.properties.content.items, false);

  const normalized = normalizeMcpSchema(schema) as Record<string, any>;
  assert.deepEqual(normalized.properties.content.items, { not: {} });
  assert.deepEqual(normalized.properties.content.prefixItems, [
    { type: "string" },
    { type: "string" },
  ]);
  assert.equal(normalized.properties.content.maxItems, 2);
});

test("array types become single-type anyOf branches", () => {
  const normalized = normalizeMcpSchema({
    type: "object",
    properties: {
      volume: { type: ["number", "null"], minimum: 0 },
      amount: { type: ["number", "string"] },
      unit: { type: ["string"] },
    },
  }) as Record<string, any>;
  assert.deepEqual(normalized.properties.volume, {
    minimum: 0,
    anyOf: [{ type: "number" }, { type: "null" }],
  });
  assert.deepEqual(normalized.properties.amount, {
    anyOf: [{ type: "number" }, { type: "string" }],
  });
  assert.deepEqual(normalized.properties.unit, { type: "string" });
});

test("an existing anyOf is kept and the type branches move into allOf", () => {
  const normalized = normalizeMcpSchema({
    type: ["string", "null"],
    anyOf: [{ minLength: 1 }, { type: "null" }],
  }) as Record<string, any>;
  assert.deepEqual(normalized.anyOf, [{ minLength: 1 }, { type: "null" }]);
  assert.deepEqual(normalized.allOf, [
    { anyOf: [{ type: "string" }, { type: "null" }] },
  ]);
  assert.equal("type" in normalized, false);
});

test("closed objects and literal values are left alone", () => {
  const input = {
    type: "object",
    additionalProperties: false,
    properties: {
      mode: { const: "fixed" },
      flags: { enum: [true, false] },
      nested: { type: "object", additionalProperties: true },
    },
  };
  assert.deepEqual(normalizeMcpSchema(input), input);
});

test("nested subschemas are normalized recursively", () => {
  const normalized = normalizeMcpSchema({
    type: "object",
    properties: {
      rows: {
        type: "array",
        items: {
          anyOf: [
            { type: "object", properties: { v: { type: ["number", "null"] } } },
            true,
          ],
        },
      },
    },
  }) as Record<string, any>;
  const branches = normalized.properties.rows.items.anyOf;
  assert.deepEqual(branches[0].properties.v, {
    anyOf: [{ type: "number" }, { type: "null" }],
  });
  assert.deepEqual(branches[1], {});
});
