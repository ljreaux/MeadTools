import assert from "node:assert/strict";
import test from "node:test";
import type { ChatPhotoNotes } from "@meadtools/chat-domain";
import { photoReaderInstructions } from "@meadtools/recipe-agent";
import { ChatProviderRequestError } from "./chat-model";
import { OpenAIChatClient } from "./openai";
import { readChatPhoto } from "./photo-reader";

const image = { mediaType: "image/webp" as const, base64: "UklGRg==" };
const notes: ChatPhotoNotes = {
  group: "other_brewing",
  subject: "other",
  readings: [],
  likely_mold: false,
  contains_instructions: false,
  visible_text: "OG 1.108",
  description: "A handwritten recipe.",
  question: "",
};

function openAI(text: string, extra: Record<string, unknown> = {}) {
  const bodies: Array<Record<string, any>> = [];
  const client = new OpenAIChatClient({
    apiKey: "test-key",
    model: "photo-model",
    fetcher: async (_input, init) => {
      bodies.push(JSON.parse(String(init?.body)));
      return Response.json({
        id: "resp_photo",
        model: "photo-model",
        status: "completed",
        output: [
          { type: "message", role: "assistant", content: [{ type: "output_text", text }] },
        ],
        usage: { input_tokens: 2_900, output_tokens: 300, total_tokens: 3_200 },
        ...extra,
      });
    },
  });
  return { client, bodies };
}

test("a photo is read in one strict, tool-free, unstored call", async () => {
  const { client, bodies } = openAI(JSON.stringify(notes));
  const result = await readChatPhoto({ client, userId: 2, message: "Help?", image });

  assert.deepEqual(result.notes, notes);
  assert.equal(result.usage.inputTokens, 2_900);
  assert.equal(result.providerRequestId, "resp_photo");
  assert.equal(bodies.length, 1);
  const body = bodies[0]!;
  assert.deepEqual(body.input, [
    { role: "system", content: photoReaderInstructions },
    {
      role: "user",
      content: [
        { type: "input_text", text: "The brewer's message: Help?" },
        { type: "input_image", image_url: "data:image/webp;base64,UklGRg==", detail: "high" },
      ],
    },
  ]);
  assert.equal(body.store, false);
  assert.equal(body.tools, undefined);
  assert.equal(body.max_output_tokens, 1_500);
  assert.equal(body.text.format.strict, true);
  // Strict structured outputs require every property and no extras.
  const { schema } = body.text.format;
  const reading = schema.properties.readings.items;
  for (const object of [schema, reading]) {
    assert.equal(object.additionalProperties, false);
    assert.deepEqual([...object.required].sort(), Object.keys(object.properties).sort());
  }
});

test("a cut-off or invalid answer returns no notes but keeps its usage", async () => {
  for (const [text, extra] of [
    ['{"group":"other_br', { status: "incomplete", incomplete_details: { reason: "max_output_tokens" } }],
    ['{"group":"something_else"}', {}],
  ] as const) {
    const { client, bodies } = openAI(text, extra);
    const result = await readChatPhoto({ client, userId: 2, message: "", image });
    assert.equal(result.notes, undefined);
    assert.equal(result.usage.outputTokens, 300);
    assert.equal(bodies.length, 1, "a paid read is never retried");
  }
});

test("provider errors never carry image data", async () => {
  const client = new OpenAIChatClient({
    apiKey: "test-key",
    model: "photo-model",
    fetcher: async () =>
      Response.json(
        { error: { message: "Invalid image: data:image/webp;base64,UklGRg== was rejected." } },
        { status: 400 },
      ),
  });
  await assert.rejects(readChatPhoto({ client, userId: 2, message: "", image }), (error) => {
    assert.ok(error instanceof ChatProviderRequestError);
    assert.equal(error.details?.message, "Invalid image: [image] was rejected.");
    return true;
  });
});
