/**
 * Rewrites JSON Schema constructs that are legal but refused or mishandled by
 * some MCP clients into equivalent portable forms, without changing which
 * values a schema accepts:
 *
 * - a bare boolean where a subschema is expected (for example the
 *   `items: false` that Zod emits for tuples) becomes `{ not: {} }` or `{}`;
 * - an array `type` such as `["number", "null"]` becomes `anyOf` branches
 *   that each have a single `type`.
 *
 * `additionalProperties` and `unevaluatedProperties` keep their boolean form:
 * clients accept it and it is the conventional way to close an object.
 */
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const SINGLE_SUBSCHEMA_KEYS = new Set([
  "items",
  "additionalItems",
  "contains",
  "not",
  "if",
  "then",
  "else",
  "propertyNames",
  "unevaluatedItems",
]);
const BOOLEAN_ALLOWED_KEYS = new Set([
  "additionalProperties",
  "unevaluatedProperties",
]);
const SUBSCHEMA_ARRAY_KEYS = new Set(["prefixItems", "anyOf", "oneOf", "allOf"]);
const SUBSCHEMA_MAP_KEYS = new Set([
  "properties",
  "patternProperties",
  "$defs",
  "definitions",
  "dependentSchemas",
]);

function isObject(value: Json | undefined): value is { [key: string]: Json } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function subschema(value: Json): Json {
  if (value === false) return { not: {} };
  if (value === true) return {};
  return isObject(value) ? normalizeMcpSchema(value) : value;
}

export function normalizeMcpSchema<T>(schema: T): T {
  if (!isObject(schema as Json)) return schema;
  const source = schema as { [key: string]: Json };
  const result: { [key: string]: Json } = {};

  for (const [key, value] of Object.entries(source)) {
    if (SINGLE_SUBSCHEMA_KEYS.has(key)) {
      result[key] = subschema(value);
    } else if (BOOLEAN_ALLOWED_KEYS.has(key)) {
      result[key] = isObject(value) ? normalizeMcpSchema(value) : value;
    } else if (SUBSCHEMA_ARRAY_KEYS.has(key) && Array.isArray(value)) {
      result[key] = value.map(subschema);
    } else if (SUBSCHEMA_MAP_KEYS.has(key) && isObject(value)) {
      result[key] = Object.fromEntries(
        Object.entries(value).map(([name, child]) => [name, subschema(child)]),
      );
    } else {
      result[key] = value;
    }
  }

  const type = result.type;
  if (Array.isArray(type) && type.length > 1) {
    delete result.type;
    const branches: Json[] = type.map((single) => ({ type: single }));
    if (Array.isArray(result.anyOf)) {
      result.allOf = [
        ...(Array.isArray(result.allOf) ? result.allOf : []),
        { anyOf: branches },
      ];
    } else {
      result.anyOf = branches;
    }
  } else if (Array.isArray(type) && type.length === 1) {
    result.type = type[0];
  }

  return result as T;
}
