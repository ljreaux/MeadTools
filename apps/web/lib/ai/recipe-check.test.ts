import assert from "node:assert/strict";
import test from "node:test";
import { runChatTurn } from "./chat-service";
import type { ChatCompletionRequest } from "./chat-model";
import { executeHostedAgentTool } from "@meadtools/recipe-agent";
import { missingWaterMessage, withoutUnstatedRecipeValues } from "./recipe-check";

const water = {
  name: "Water",
  stage: "primary",
  amount: { kind: "volume", value: 1, unit: "gal" },
};

test("claims and measurements nobody gave are removed, and given ones stay", () => {
  const { input, removed } = withoutUnstatedRecipeValues(
    {
      ingredients: [water],
      claims: {
        volumes: [{ value: 3, unit: "gal", stage: "primary" }],
        primaryOg: { value: 1.14, unit: "SG" },
        fermentationFg: 1.012,
        finishedAbvPercent: 15,
      },
      measurements: { primaryOg: 1.14, fermentationFg: 1.012 },
      stabilizers: [
        { stage: "racked", ph: 3.4, abvPercent: 15, abvSource: "recipeClaim" },
        { stage: "packaging", abvPercent: 14 },
      ],
    },
    ["About 3 gallons. FG: 1.012"],
  );
  assert.deepEqual(input, {
    ingredients: [water],
    claims: {
      volumes: [{ value: 3, unit: "gal", stage: "primary" }],
      fermentationFg: 1.012,
    },
    measurements: { fermentationFg: 1.012 },
    stabilizers: [
      { stage: "racked" },
      { stage: "packaging", abvPercent: 14 },
    ],
  });
  assert.deepEqual(removed, [
    "claims.primaryOg",
    "claims.finishedAbvPercent",
    "measurements.primaryOg",
    "stabilizers[0].ph",
    "stabilizers[0].abvPercent",
  ]);
});

for (const [text, og, abv] of [
  ["OG 1.120, 14.5% ABV", 1.12, 14.5],
  ["OG 1,120 und 14,5 % ABV", 1.12, 14.5],
  ["og of 1120, abv 14.5", 1.12, 14.5],
] as const) {
  test(`stated values are recognized however they are written: ${text}`, () => {
    const { removed } = withoutUnstatedRecipeValues(
      {
        claims: {
          primaryOg: { value: og, unit: "SG" },
          finishedAbvPercent: abv,
        },
      },
      [text],
    );
    assert.deepEqual(removed, []);
  });
}

const honey = {
  name: "Honey",
  stage: "primary",
  amount: { kind: "weight", value: 4, unit: "lb" },
  brix: 79.6,
};

async function waterMessage(
  text: string,
  ingredients: object[],
  claims?: object,
) {
  const input = { ingredients, ...(claims ? { claims } : {}) };
  const execution = await executeHostedAgentTool("evaluate_recipe", input);
  assert.equal(execution.status, "ok");
  return missingWaterMessage(input, execution, [text]);
}

const batch = (value: number) => ({
  volumes: [{ value, unit: "gal", stage: "primary" }],
});
const juice = {
  name: "Apple juice",
  stage: "primary",
  amount: { kind: "volume", value: 4, unit: "gal" },
  brix: 12,
};

test("a recipe topped up with an unlisted amount of water gets the amount, not a wrong gravity", async () => {
  const text = "4 lb honey, water to about 1 gallon";
  const message = await waterMessage(text, [honey], batch(1));
  const missing = Number(message?.match(/again with ([\d.]+) L of water/)?.[1]);
  assert.ok(missing > 2 && missing < 3.5, message);
  assert.doesNotMatch(String(message), /1\.\d{3}/);

  const filled = {
    ...water,
    amount: { kind: "volume", value: missing, unit: "L" },
  };
  assert.equal(await waterMessage(text, [honey, filled], batch(1)), undefined);
});

test("juice topped up with water is held back too", async () => {
  const message = await waterMessage(
    "4 gal apple juice, 4 lb honey, top up with water to 6 gallons",
    [juice, honey],
    batch(6),
  );
  assert.match(String(message), /L of water added in primary/);
});

for (const [name, text, ingredients, gallons] of [
  [
    "a juice recipe that doesn't fill its batch",
    "5 gallon cyser: 4 gal apple juice and 4 lb honey",
    [juice, honey],
    5,
  ],
  ["a recipe that says no water", "No-water melomel, 1 gallon", [honey], 1],
  [
    "a recipe that says it has no added water",
    "1 gallon, without any added water",
    [honey],
    1,
  ],
  ["a German recipe without water", "4 L Met ohne Wasser", [honey], 1],
] as const) {
  test(`${name} isn't held back or told to add water`, async () => {
    assert.equal(
      await waterMessage(text, [...ingredients], batch(gallons)),
      undefined,
    );
  });
}

test("honey and fruit that never mention water lead to a question, not added water", async () => {
  const message = await waterMessage("1 gallon: 4 lb honey", [honey], batch(1));
  assert.match(String(message), /don't add any\. Ask the brewer/);
  assert.doesNotMatch(String(message), /run this again/);
});

test("the check isn't held back when water is listed or nothing is missing", async () => {
  // The recipe gives its water, so a batch claim that's too big is a finding.
  assert.equal(
    await waterMessage("1 gal water for 5 gallons", [honey, water], batch(5)),
    undefined,
  );
  assert.equal(await waterMessage("water to fill", [honey]), undefined);
});

test("an invented OG never reaches the recipe check, and the model is told", async () => {
  const requests: ChatCompletionRequest[] = [];
  let calls = 0;
  await runChatTurn({
    userId: 7,
    maxOutputTokens: 1000,
    maxToolCalls: 8,
    request: {
      messages: [
        { role: "user", content: "Check this mead recipe: 1 gal water, FG 1.012." },
      ],
    },
    client: {
      async complete(request) {
        requests.push({
          ...request,
          messages: structuredClone(request.messages),
        });
        calls++;
        return {
          id: `response-${calls}`,
          model: "offline",
          message:
            calls === 1
              ? {
                  role: "assistant",
                  content: null,
                  tool_calls: [
                    {
                      id: "check",
                      type: "function",
                      function: {
                        name: "evaluate_recipe",
                        arguments: JSON.stringify({
                          ingredients: [water],
                          claims: {
                            primaryOg: { value: 1.14, unit: "SG" },
                            fermentationFg: 1.012,
                          },
                        }),
                      },
                    },
                  ],
                }
              : { role: "assistant", content: "Checked." },
          usage: {
            inputTokens: 10,
            cachedInputTokens: 0,
            outputTokens: 10,
            totalTokens: 20,
          },
        };
      },
    },
  });
  const sent = JSON.parse(String(requests[1].messages.at(-1)?.content));
  assert.equal(sent.status, "ok");
  assert.deepEqual(sent.removedInputs, ["claims.primaryOg"]);
  assert.match(sent.message, /never gave/);
  assert.doesNotMatch(JSON.stringify(requests[1].messages), /1\.14/);
  assert.equal(sent.result.claims.fermentationFg, 1.012);
});
