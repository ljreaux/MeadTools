import assert from "node:assert/strict";
import test from "node:test";
import { runChatTurn } from "./chat-service";
import type { ChatCompletionRequest, ChatModelClient } from "./chat-model";

const limits = { userId: 7, maxOutputTokens: 1000, maxToolCalls: 8 };

/** Every scripted call reports 20 tokens. */
function scripted(
  steps: Array<string | { name: string; input: unknown }>,
  requests: ChatCompletionRequest[],
): ChatModelClient {
  let n = 0;
  return {
    async complete(request) {
      requests.push({ ...request, messages: structuredClone(request.messages) });
      const step = steps[n++];
      assert.ok(step, "Unexpected provider call");
      return {
        id: `response-${n}`,
        model: "offline",
        message:
          typeof step === "string"
            ? { role: "assistant", content: step }
            : {
                role: "assistant",
                content: null,
                tool_calls: [
                  {
                    id: `call-${n}`,
                    type: "function",
                    function: {
                      name: step.name,
                      arguments: JSON.stringify(step.input),
                    },
                  },
                ],
              },
        usage: {
          inputTokens: 10,
          cachedInputTokens: 0,
          outputTokens: 10,
          totalTokens: 20,
        },
      };
    },
  };
}

test("a turn that reaches the token limit answers from its results instead of discarding them", async () => {
  const requests: ChatCompletionRequest[] = [];
  const result = await runChatTurn({
    ...limits,
    maxTotalProviderTokens: 30,
    request: {
      messages: [
        { role: "user", content: "What is my mead's ABV from 1.100 to 1.000?" },
      ],
    },
    additiveLookup: async () => [],
    client: scripted(
      [
        {
          name: "calculate_abv",
          input: { originalGravity: 1.1, finalGravity: 1 },
        },
        { name: "search_additives", input: {} },
        "Your mead is about 13% ABV.",
      ],
      requests,
    ),
  });
  assert.equal(result.answer, "Your mead is about 13% ABV.");
  assert.equal(requests.length, 3);
  assert.ok(requests[1].tools?.length);
  assert.equal(requests[2].tools, undefined);
  assert.match(
    String(requests[2].messages.at(-1)?.content),
    /using only the results above/,
  );
  assert.match(JSON.stringify(requests[2].messages), /abvPercent/);
});

test("the last call at the token limit happens once and never runs another tool", async () => {
  const requests: ChatCompletionRequest[] = [];
  const result = await runChatTurn({
    ...limits,
    maxTotalProviderTokens: 10,
    request: { messages: [{ role: "user", content: "Find a mead additive." }] },
    additiveLookup: async () => [],
    client: scripted(
      [
        { name: "search_additives", input: {} },
        { name: "search_additives", input: {} },
      ],
      requests,
    ),
  });
  assert.equal(requests.length, 2);
  assert.equal(result.toolResults.length, 1);
  assert.match(result.answer, /couldn’t finish/);
  assert.doesNotMatch(result.answer, /token|already gathered/);
});

test("searching the ingredient catalog again reuses the list already in the conversation", async () => {
  const requests: ChatCompletionRequest[] = [];
  let lookups = 0;
  await runChatTurn({
    ...limits,
    request: {
      messages: [{ role: "user", content: "Check my berry mead recipe." }],
    },
    ingredientLookup: async () => {
      lookups++;
      return [{ id: 1, name: "Blueberry", category: "fruit", brix: 10 }];
    },
    client: scripted(
      [
        { name: "search_ingredients", input: { query: "blueberry" } },
        { name: "search_ingredients", input: { query: "raspberry" } },
        "Checked.",
      ],
      requests,
    ),
  });
  assert.equal(lookups, 1);
  const lists = requests[2].messages
    .filter((message) => message.role === "tool")
    .map((message) => String(message.content));
  assert.match(lists[0], /Blueberry/);
  assert.doesNotMatch(lists[1], /Blueberry/);
  assert.match(lists[1], /already have above/);
});
