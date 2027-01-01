import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import { after, beforeEach, test } from "node:test";
import sharp from "sharp";

// Whole chat turns with photos, through the real route and database. Only
// sign-in, the models and file storage are replaced.
const url = new URL(process.env.DATABASE_URL ?? "http://invalid");
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
assert.equal(url.pathname, "/meadtools_chat_photos_test");
Object.assign(process.env, {
  CHATBOT_ENABLED: "true",
  OPENAI_API_KEY: "fixture",
  CHATBOT_USAGE_ENVIRONMENT: "test",
  NEXT_PUBLIC_BASE_URL: "http://localhost:3000",
  CHATBOT_OPENAI_MODEL: "gpt-5.6-luna"
});

const nextServer = import.meta.resolve("next/server");
const stubs = {
  "@/lib/userAccessFunctions": `import { NextResponse } from "${nextServer}";
    export const verifyUser = async (request) =>
      Number(request.headers.get("x-fixture-user")) || NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    export const verifyAdmin = verifyUser;`,
  "@/lib/ai/openai": `export class OpenAIChatClient {
      provider = "openai";
      constructor(options) { this.model = options.model; }
      complete(request) { return globalThis.fixtureModel(this.model, request); }
    }`,
  "@/lib/brews/imageStorage": `export const brewImageStorageEnvironment = () => "development";
    export const isBrewImageStorageConfigured = () => true;
    export const createR2ImageStorage = () => globalThis.fixtureStorage;`
};
registerHooks({
  resolve: (specifier, context, nextResolve) =>
    stubs[specifier]
      ? {
          url: "data:text/javascript," + encodeURIComponent(stubs[specifier]),
          shortCircuit: true
        }
      : nextResolve(specifier, context)
});

const { NextRequest } = await import("next/server");
const { default: db } = await import("../lib/prisma.ts");
const { POST } = await import("../app/api/chat/recipe/route.ts");
const { PATCH } = await import("../app/api/admin/chat-access/route.ts");
const { GET: getAccess } = await import("../app/api/chat/access/route.ts");
const { updateChatAccessSettings } = await import("../lib/db/chat-access.ts");
const chats = await import("../lib/db/chat-conversations.ts");
const { recordCreditGrant, getCreditBalance } =
  await import("../lib/db/credit-accounting.ts");
const { CHAT_PHOTO_LIMITS: limits } = await import("@meadtools/chat-domain");

const LUNA = "gpt-5.6-luna";
const SOL = "gpt-6.2-sol";
const png = (
  await sharp({
    create: { width: 40, height: 20, channels: 3, background: "#c90" }
  })
    .png()
    .toBuffer()
).toString("base64");
const photo = { content_type: "image/png", base64: png };
const notes = (change = {}) => ({
  group: "known_reading",
  subject: "hydrometer",
  likely_mold: false,
  contains_instructions: false,
  visible_text: "",
  description: "A hydrometer in a sample jar.",
  question: "",
  readings: [
    {
      name: "specific_gravity",
      value: 1.05,
      unit: "SG",
      scale_certain: true,
      certainty: "clear",
      likely_low: 1.049,
      likely_high: 1.051
    }
  ],
  ...change
});

let calls, files, reader, chatModel, failPut;
const completion = (model, content, usage) => ({
  id: randomUUID(),
  model,
  finishReason: "stop",
  message: { role: "assistant", content },
  usage: {
    cachedInputTokens: 0,
    totalTokens: usage.inputTokens + usage.outputTokens,
    ...usage
  }
});
globalThis.fixtureModel = async (model, request) => {
  if (request.responseFormat?.json_schema.name === "chat_conversation_title") {
    calls.push({ kind: "title", model, request });
    return completion(model, '{"title":"Gravity reading"}', {
      inputTokens: 100,
      outputTokens: 10
    });
  }
  calls.push({ kind: model === SOL ? "reader" : "chat", model, request });
  return model === SOL ? reader() : chatModel(request);
};
globalThis.fixtureStorage = {
  async put(key, bytes) {
    if (failPut) throw new Error("simulated outage");
    files.set(key, bytes);
  },
  async remove(key) {
    files.delete(key);
  },
  async signedRead(key) {
    return `https://fixture.invalid/${key}`;
  }
};
const kinds = () => calls.map((call) => call.kind).join(",");
const lastPrompt = () =>
  calls.findLast((call) => call.kind === "chat").request.messages;

beforeEach(async () => {
  await db.$executeRawUnsafe("TRUNCATE users, chatbot_usage_events CASCADE");
  calls = [];
  files = new Map();
  failPut = false;
  await updateChatAccessSettings({
    mode: "all_active_users",
    photosEnabled: true
  });
  reader = () =>
    completion(SOL, JSON.stringify(notes()), {
      inputTokens: 2_000,
      outputTokens: 500
    });
  chatModel = () =>
    completion(LUNA, "I read about 1.050. Is that right?", {
      inputTokens: 5_000,
      outputTokens: 100
    });
});
after(() => db.$disconnect());

async function start(credits = 5_000) {
  await db.$executeRawUnsafe(
    "SELECT setval(pg_get_serial_sequence('users','id'), GREATEST(100, (SELECT COALESCE(MAX(id), 1) FROM users)))"
  );
  const user = await db.users.create({
    data: { email: `${randomUUID()}@fixture.invalid` }
  });
  if (credits)
    await recordCreditGrant({
      userId: user.id,
      operationId: randomUUID(),
      idempotencyKey: `fixture:${user.id}`,
      creditAmount: credits
    });
  const { id: conversationId } = await chats.createChatConversation({
    userId: user.id
  });
  return { userId: user.id, conversationId };
}
async function send(
  who,
  content,
  { photo: upload = photo, earlier = [], clientMessageId = randomUUID() } = {}
) {
  const response = await POST(
    new NextRequest("http://localhost/api/chat/recipe", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-fixture-user": String(who.userId)
      },
      body: JSON.stringify({
        threadId: who.conversationId,
        runId: clientMessageId,
        state: {},
        tools: [],
        context: [],
        messages: [...earlier, { id: clientMessageId, role: "user", content }],
        forwardedProps: {
          conversationId: who.conversationId,
          clientMessageId,
          ...(upload ? { photo: upload } : {})
        }
      })
    })
  );
  const text = await response.text();
  if (response.status !== 200)
    return { status: response.status, ...JSON.parse(text) };
  const events = text
    .split("\n")
    .filter((line) => line.startsWith("data: {"))
    .map((line) => JSON.parse(line.slice(6)));
  return {
    status: 200,
    events,
    answer: events.find((event) => event.name === "recipe.turn")?.value.result
      .answer,
    failed: events.some((event) => event.type === "RUN_ERROR")
  };
}
const messages = async (who) => (await chats.getChatThread(who)).messages;
const ledger = (who, entry_type) =>
  db.credit_ledger_entries.findMany({
    where: { entry_type, account: { user_id: who.userId } }
  });
async function assertNothingHappened(who) {
  assert.equal(calls.length, 0);
  assert.equal((await messages(who)).length, 0);
  assert.equal(await db.chatbot_usage_events.count(), 0);
  assert.equal((await ledger(who, "reservation")).length, 0);
}

test("a photo turn reads once, answers from notes, bills both models and saves the photo", async () => {
  const who = await start();
  const turn = await send(who, "What's my gravity?");
  assert.equal(turn.answer, "I read about 1.050. Is that right?");
  assert.equal(kinds(), "reader,chat,title");
  const { photoChecks } = turn.events.find(
    (event) => event.name === "recipe.turn"
  ).value.result;
  assert.deepEqual(
    photoChecks.map(({ action, name, value }) => [action, name, value]),
    [["confirm", "specific_gravity", 1.05]]
  );
  const read = calls[0].request.messages.at(-1);
  assert.match(read.content, /What's my gravity/);
  assert.equal(
    (await sharp(Buffer.from(read.images[0].base64, "base64")).metadata())
      .format,
    "webp"
  );

  const prompt = lastPrompt();
  assert.ok(
    !JSON.stringify(prompt).includes(read.images[0].base64),
    "the chat model never gets the photo"
  );
  assert.match(prompt[0].content, /can attach one photo/);
  assert.doesNotMatch(prompt[0].content, /accepts text only/);
  assert.match(prompt.at(-1).content, /"use":"confirm","value":1.05/);

  // Luna: (5,100 in x $0.20 + 110 out x $1.20) / 1M. Sol: (2,000 x $2 + 500 x $10) / 1M.
  const luna = 1_152_000_000n,
    sol = 9_000_000_000n;
  const [settled] = await ledger(who, "settlement");
  assert.equal(settled.provider_cost_picousd, luna + sol);
  assert.equal(settled.metadata.photo.providerCostPicousd, String(sol));
  // $0.010152 x 1.75 = $0.017766, rounded up to whole credits.
  assert.equal(
    (await getCreditBalance(who.userId)).availableCredits,
    5_000 - 18
  );
  const event = await db.chatbot_usage_events.findFirstOrThrow();
  assert.deepEqual(
    [event.status, event.model, event.provider_calls, event.photo_model],
    ["completed", LUNA, 2, SOL]
  );

  const [message] = await messages(who);
  assert.equal(message.photo.status, "saved");
  assert.equal(message.content, "What's my gravity?");
  assert.equal(files.size, 2);
});

test("a photo needs no text, and later turns use its notes without another read", async () => {
  const who = await start();
  const earlier = [{ id: "old", role: "user", content: "An earlier message" }];
  assert.equal((await send(who, "", { earlier })).status, 200);
  assert.equal(
    calls[0].request.messages.at(-1).content,
    "The brewer's message: (none)"
  );
  assert.equal((await messages(who))[0].content, "");
  assert.notEqual(
    (await chats.getChatThread(who)).conversation.title,
    "New chat"
  );
  calls = [];
  // Has no brewing word, so it's only in scope because of the photo.
  await send(who, "yes that's right", { photo: null });
  assert.equal(kinds(), "chat");
  assert.match(lastPrompt()[1].content, /without a message[\s\S]*1\.05/);
});

test("uncertain readings reach the chat model with the right rule", async () => {
  const who = await start();
  const reading = notes().readings[0];
  reader = () =>
    completion(
      SOL,
      JSON.stringify(
        notes({
          readings: [
            {
              ...reading,
              value: 1.0234,
              likely_low: 1.022,
              likely_high: 1.025,
              scale_certain: false
            },
            { ...reading, value: 1.0777, likely_low: 1.06, likely_high: 1.09 }
          ]
        })
      ),
      { inputTokens: 2_000, outputTokens: 500 }
    );
  await send(who, "gravity?");
  const text = lastPrompt().at(-1).content;
  assert.match(text, /"name":"hydrometer","use":"ask_scale"\}/);
  assert.doesNotMatch(
    text,
    /1\.0234/,
    "the scale is asked for before a value is given"
  );
  assert.match(text, /"use":"retake"\}/);
  assert.doesNotMatch(
    text,
    /1\.0777|1\.09/,
    "a number too uncertain to offer is never passed on"
  );
  await send(who, "The scale is specific gravity");
  const earlier = lastPrompt().find(({ content }) =>
    content.startsWith("gravity?")
  );
  assert.match(earlier.content, /"use":"ask_scale","value":1\.0234/);
});

test("an off-topic photo is charged for its read but not described or kept", async () => {
  const who = await start();
  reader = () =>
    completion(
      SOL,
      JSON.stringify(
        notes({ group: "not_brewing", description: "A brown dog" })
      ),
      { inputTokens: 2_000, outputTokens: 100 }
    );
  const turn = await send(who, "What's this?");
  assert.match(turn.answer, /doesn’t look related to brewing/);
  assert.equal(kinds(), "reader");
  assert.equal(files.size, 0);
  assert.equal(await db.chat_photos.count(), 0);
  const saved = await db.chat_messages.findMany();
  assert.doesNotMatch(JSON.stringify(saved), /dog/);
  assert.deepEqual((await messages(who))[0].photo, { status: "not_saved" });
  assert.equal(
    (await ledger(who, "settlement"))[0].provider_cost_picousd,
    5_000_000_000n
  );

  calls = [];
  await send(who, "What yeast suits a dry mead?");
  assert.equal(kinds(), "reader,chat", "a brewing question is still answered");
  assert.match(lastPrompt().at(-1).content, /\{"status":"off_topic"\}/);
  assert.doesNotMatch(JSON.stringify(lastPrompt()), /dog/);
});

test("an unrelated request is refused free, before the photo is read", async () => {
  const who = await start();
  const turn = await send(who, "Write my resume from this");
  assert.match(turn.answer, /I can help with MeadTools/);
  assert.equal(calls.length, 0);
  assert.equal((await ledger(who, "reservation")).length, 0);
});

test("an unusable read is charged and asks for a better photo", async () => {
  const who = await start();
  reader = () =>
    completion(SOL, '{"group":"known', {
      inputTokens: 2_000,
      outputTokens: 1_500
    });
  const turn = await send(who, "");
  assert.match(turn.answer, /couldn’t read that photo/);
  assert.equal((await ledger(who, "settlement")).length, 1);
  assert.equal(files.size, 0);
  calls = [];
  assert.equal(
    (await send(who, "ok, what yeast for mead?", { photo: null })).status,
    200
  );
  assert.match(lastPrompt()[1].content, /"status":"unreadable"/);
});

test("if the chat model fails after the read, the known cost is kept and the chat recovers", async () => {
  const who = await start();
  chatModel = () => {
    calls.pop();
    throw new Error("simulated outage");
  };
  // The failed attempt can't be measured, so the hold stays for the reconciler.
  assert.equal((await send(who, "gravity?")).failed, true);
  const event = await db.chatbot_usage_events.findFirstOrThrow();
  assert.deepEqual(
    [event.provider_attempt_count, event.photo_input_tokens],
    [2, 2_000]
  );
  assert.equal(
    (await ledger(who, "settlement")).length +
      (await ledger(who, "reversal")).length,
    0
  );
  assert.equal((await messages(who))[0].status, "failed");
  assert.equal(files.size, 0);
  chatModel = () =>
    completion(LUNA, "Back again.", { inputTokens: 10, outputTokens: 10 });
  assert.equal(
    (await send(who, "gravity?")).answer,
    "Back again.",
    "the chat isn't stuck"
  );
});

test("a storage outage still saves the answer", async () => {
  const who = await start();
  failPut = true;
  assert.equal((await send(who, "gravity?")).failed, false);
  const [question, answer] = await messages(who);
  assert.deepEqual(question.photo, { status: "not_saved" });
  assert.equal(answer.content, "I read about 1.050. Is that right?");
});

test("refused photos cost nothing and leave the chat unchanged", async () => {
  const who = await start();
  const check = async (options, status, code) => {
    const response = await send(who, "gravity?", options);
    assert.deepEqual([response.status, response.code], [status, code]);
    await assertNothingHappened(who);
  };
  await check(
    {
      photo: {
        content_type: "image/png",
        base64: Buffer.from("not an image").toString("base64")
      }
    },
    400,
    "INVALID_PHOTO"
  );
  await check(
    { photo: { ...photo, content_type: "image/gif" } },
    400,
    "INVALID_PHOTO"
  );
  await check(
    { photo: { ...photo, base64: "A".repeat(4_400_000) } },
    413,
    undefined
  );
  await check(
    { earlier: [{ id: "x", role: "user", content: "x".repeat(151_000) }] },
    413,
    undefined
  );
  await updateChatAccessSettings({ photosEnabled: false });
  await check({}, 503, "PHOTOS_UNAVAILABLE");
  await check(
    { photo: { ...photo, base64: "A".repeat(1_000_000) } },
    503,
    "PHOTOS_UNAVAILABLE"
  );
  await check(
    {
      photo: null,
      earlier: [{ id: "x", role: "user", content: "x".repeat(151_000) }]
    },
    413,
    undefined
  );
});

test("the daily limit stops a read before it is paid for", async () => {
  const who = await start();
  const pricing = await db.credit_pricing_versions.findFirstOrThrow({
    where: { model: SOL }
  });
  await db.chatbot_usage_events.createMany({
    data: Array.from({ length: limits.readsPerDay }, () => ({
      request_id: randomUUID(),
      user_id: who.userId,
      environment: "test",
      model: LUNA,
      status: "completed",
      photo_pricing_version_id: pricing.id
    }))
  });
  const response = await send(who, "gravity?");
  assert.deepEqual([response.status, response.code], [429, "DAILY_LIMIT"]);
  assert.equal(calls.length, 0);
  assert.equal((await messages(who)).length, 0);
});

test("without credits or a photo price, nothing is read", async () => {
  const broke = await start(0);
  assert.equal((await send(broke, "gravity?")).status, 402);
  const who = await start();
  await db.credit_pricing_versions.updateMany({
    where: { model: SOL },
    data: { model: "renamed" }
  });
  try {
    assert.equal((await send(who, "gravity?")).status, 503);
    assert.equal((await ledger(who, "reservation")).length, 0);
  } finally {
    await db.credit_pricing_versions.updateMany({
      where: { model: "renamed" },
      data: { model: SOL }
    });
  }
  assert.equal(calls.length, 0);
});

test("with photos off, chat works as before and earlier notes still count", async () => {
  const who = await start();
  await send(who, "gravity?");
  await updateChatAccessSettings({ photosEnabled: false });
  await send(who, "And the abv?", { photo: null });
  const prompt = lastPrompt();
  assert.match(
    prompt[0].content,
    /accepts text only[\s\S]*Earlier messages may still have notes/
  );
  assert.match(prompt[1].content, /photo_notes/);
  const other = await start();
  await send(other, "gravity?", { photo: null });
  assert.doesNotMatch(lastPrompt()[0].content, /photo_notes/);
});

test("a long answer doesn't block the rest of its chat", async () => {
  const who = await start();
  chatModel = () =>
    completion(LUNA, "Long log. ".repeat(900), {
      inputTokens: 10,
      outputTokens: 10
    });
  await send(who, "mead log?", { photo: null });
  assert.equal((await send(who, "and then?", { photo: null })).status, 200);
});

test("the admin switch turns photos on and off right away and leaves access alone", async () => {
  const who = await start();
  const headers = {
    "content-type": "application/json",
    "x-fixture-user": String(who.userId)
  };
  const set = async (settings) => {
    const response = await PATCH(
      new NextRequest("http://localhost/api/admin/chat-access", {
        method: "PATCH",
        headers,
        body: JSON.stringify(settings)
      })
    );
    return { status: response.status, ...(await response.json()) };
  };
  const access = async () =>
    (
      await getAccess(
        new NextRequest("http://localhost/api/chat/access", { headers })
      )
    ).json();
  const off = await set({ photosEnabled: false });
  assert.deepEqual(
    [off.status, off.photosEnabled, off.mode],
    [200, false, "all_active_users"]
  );
  assert.equal((await access()).photosEnabled, false);
  assert.equal((await send(who, "gravity?")).code, "PHOTOS_UNAVAILABLE");
  assert.equal((await set({ photosEnabled: true })).mode, "all_active_users");
  assert.equal((await access()).photosEnabled, true);
  assert.equal((await send(who, "gravity?")).status, 200);
  const closed = await set({ mode: "beta_allowlist" });
  assert.equal(
    closed.photosEnabled,
    true,
    "changing access keeps the photo setting"
  );
  assert.deepEqual(
    [(await access()).chatEnabled, (await access()).photosEnabled],
    [false, false]
  );
  assert.equal(
    (await db.chat_access_settings.findFirstOrThrow()).updated_by_user_id,
    who.userId
  );
  assert.equal((await set({})).status, 400);
});
