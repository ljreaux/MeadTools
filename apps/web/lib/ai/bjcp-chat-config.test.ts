import assert from "node:assert/strict";
import test from "node:test";
import { getBjcpModelSettings } from "./bjcp-chat-config";
import { getChatbotConfig } from "./chat-config";
import { OpenAIChatClient } from "./openai";

test("free helper defaults to GPT-6 Luna independently of hosted GPT-5.6 Luna", () => {
  const environment = { CHATBOT_ENABLED: "true", OPENAI_API_KEY: "offline" };
  assert.deepEqual(getBjcpModelSettings(environment), { model: "gpt-6-luna", reasoningEffort: "medium" });
  assert.equal(getChatbotConfig(environment)?.model, "gpt-5.6-luna");
  const overrides = { ...environment, CHATBOT_OPENAI_MODEL: "hosted-only", BJCP_OPENAI_MODEL: "helper-only" };
  assert.equal(getBjcpModelSettings(overrides).model, "helper-only");
  assert.equal(getChatbotConfig(overrides)?.model, "hosted-only");
  assert.equal(getBjcpModelSettings({ BJCP_OPENAI_MODEL: "   " }).model, "gpt-6-luna");
});

test("helper model settings reach the Responses request with medium reasoning", async () => {
  const settings = getBjcpModelSettings({});
  let body: Record<string, unknown> | undefined;
  const client = new OpenAIChatClient({ apiKey: "offline", model: settings.model,
    fetcher: async (_url, init) => {
      body = JSON.parse(String(init?.body));
      return Response.json({ id: "offline", model: settings.model, status: "completed", output: [{ type: "function_call", call_id: "classify", name: "classify_bjcp_mead", arguments: "{}" }],
        usage: { input_tokens: 100, output_tokens: 25, total_tokens: 125 } });
    },
  });
  await client.complete({ messages: [{ role: "user", content: "Classify my mead." }], userId: 0, maxOutputTokens: 600, reasoningEffort: settings.reasoningEffort });
  assert.equal(body?.model, "gpt-6-luna");
  assert.deepEqual(body?.reasoning, { effort: "medium" });
  assert.equal(body?.max_output_tokens, 600);
});
