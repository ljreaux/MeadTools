import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, beforeEach, test } from "node:test";

// Destructive setup is deliberately limited to this disposable database.
const url = new URL(process.env.DATABASE_URL ?? "http://invalid");
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
assert.equal(url.pathname, "/meadtools_chat_photos_test");

const { default: db } = await import("../lib/prisma.ts");
const { createChatPhotoService } = await import("../lib/db/chat-photos.ts");
const chats = await import("../lib/db/chat-conversations.ts");
const { purgeAccountData } = await import("../lib/account-deletion/purge.ts");
const { deleteUser } = await import("../lib/db/users.ts");
const { CHAT_PHOTO_LIMITS: limits } = await import("@meadtools/chat-domain");

// The route runs for real; only sign-in and the storage provider are replaced.
const nextServer = import.meta.resolve("next/server");
const { registerHooks } = await import("node:module");
const stub = (source) => ({ url: "data:text/javascript," + encodeURIComponent(source), shortCircuit: true });
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/ai/chat-access")
      return stub(`import { NextResponse } from "${nextServer}";
        export const requireChatbotUser = async (request) => {
          const userId = Number(request.headers.get("x-fixture-user"));
          return userId ? { userId } : NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        };`);
    return nextResolve(specifier, context);
  },
});
const { NextRequest } = await import("next/server");
const { GET } = await import("../app/api/chat/photos/[photoId]/route.ts");
hooks.deregister();

let files;
let duringPut;
let failRemove;
const storage = {
  async put(key, bytes) {
    files.set(key, bytes);
    await duringPut?.(key);
  },
  async remove(key) {
    if (failRemove) throw new Error("simulated storage outage");
    files.delete(key);
  },
  async signedRead(key) {
    return `https://fixture.invalid/${key}?expires=60`;
  },
};
const photos = createChatPhotoService({ database: db, storage: () => storage });
const photo = (bytes = 512) => ({
  image: Buffer.alloc(bytes), thumbnail: Buffer.alloc(64), width: 16, height: 8,
});
const code = (expected) => (error) => error?.code === expected;
const minutes = (n) => new Date(Date.now() + n * 60_000);

beforeEach(async () => {
  await db.$executeRawUnsafe("TRUNCATE users, chatbot_usage_events CASCADE");
  files = new Map();
  duringPut = undefined;
  failRemove = false;
});
after(() => db.$disconnect());

async function owner() {
  // User 1 is the protected admin, so never let a fixture take that ID.
  await db.$executeRawUnsafe("SELECT setval(pg_get_serial_sequence('users','id'), GREATEST(100, (SELECT COALESCE(MAX(id), 1) FROM users)))");
  const user = await db.users.create({ data: { email: `${randomUUID()}@fixture.invalid` } });
  return { userId: user.id, email: user.email };
}
async function chat(userId, messages = 1) {
  const { id: conversationId } = await chats.createChatConversation({ userId });
  await db.chat_messages.createMany({
    data: Array.from({ length: messages }, (_, i) => ({
      conversation_id: conversationId, sequence: i + 1, role: "user",
      status: "complete", content: "What is this?",
    })),
  });
  const rows = await db.chat_messages.findMany({
    where: { conversation_id: conversationId }, orderBy: { sequence: "asc" },
  });
  return { conversationId, messageIds: rows.map((row) => row.id), messageId: rows[0].id };
}
async function storedPhoto() {
  const user = await owner();
  const thread = await chat(user.userId);
  const saved = await photos.store({ userId: user.userId, messageId: thread.messageId, photo: photo() });
  assert.equal(files.size, 2);
  return { ...user, ...thread, photoId: saved.id };
}
async function assertFilesGone() {
  assert.deepEqual(await photos.cleanup(), { cleaned: 1, failed: 0 });
  assert.equal(files.size, 0);
  assert.equal(await db.chat_photos.count(), 0);
}

test("only the owner can open a photo, and only while its chat is live", async () => {
  const p = await storedPhoto();
  const read = (userId, now) =>
    photos.signedRead({ userId, photoId: p.photoId, variant: "thumbnail", now });
  const link = await read(p.userId);
  assert.match(link.url, new RegExp(`^https://fixture.invalid/development/chat-photos/${p.photoId}/thumbnail.webp`));
  assert.ok(new Date(link.expires_at) <= minutes(1));
  const other = await owner();
  await assert.rejects(read(other.userId), code("NOT_FOUND"));
  await assert.rejects(read(p.userId, new Date(Date.now() + 91 * 86_400_000)), code("NOT_FOUND"));
  assert.deepEqual(await photos.cleanup(), { cleaned: 0, failed: 0 }, "a live photo is kept");
  assert.equal(files.size, 2);
});

test("a photo can't be added to someone else's message, twice, or to an answer", async () => {
  const p = await storedPhoto();
  const other = await owner();
  await assert.rejects(photos.store({ userId: other.userId, messageId: p.messageId, photo: photo() }), code("NOT_FOUND"));
  await assert.rejects(photos.store({ userId: p.userId, messageId: p.messageId, photo: photo() }), code("ALREADY_ATTACHED"));
  const answer = await db.chat_messages.create({ data: {
    conversation_id: p.conversationId, sequence: 2, role: "assistant", status: "complete", content: "Hi" } });
  await assert.rejects(photos.store({ userId: p.userId, messageId: answer.id, photo: photo() }), code("NOT_FOUND"));
  assert.equal(files.size, 2);
});

test("deleting a chat blocks the photo at once and deletes its files", async () => {
  const p = await storedPhoto();
  await chats.deleteChatConversation(p);
  await assert.rejects(photos.signedRead({ ...p, variant: "image" }), code("NOT_FOUND"));
  await assertFilesGone();
});

test("chat expiry deletes photo files", async () => {
  await storedPhoto();
  assert.equal(await chats.purgeExpiredChatConversations(new Date(Date.now() + 91 * 86_400_000)), 1);
  await assertFilesGone();
});

test("deleting an account deletes photo files", async () => {
  const p = await storedPhoto();
  await db.$transaction((tx) => purgeAccountData(tx, { ...p, keepPublicRecipes: false }));
  await assertFilesGone();
});

test("deactivating an account deletes photo files", async () => {
  const p = await storedPhoto();
  await deleteUser(p.userId);
  await assert.rejects(photos.signedRead({ ...p, variant: "image" }), code("NOT_FOUND"));
  await assertFilesGone();
});

test("a chat deleted during an upload leaves nothing behind", async () => {
  const user = await owner();
  const thread = await chat(user.userId);
  duringPut = async (key) => {
    if (key.endsWith("image.webp")) await chats.deleteChatConversation({ ...user, ...thread });
  };
  await assert.rejects(photos.store({ ...user, ...thread, photo: photo() }), code("NOT_FOUND"));
  // The writer's lease protects files that could still be arriving.
  assert.deepEqual(await photos.cleanup(), { cleaned: 0, failed: 0 });
  assert.deepEqual(await photos.cleanup(minutes(11)), { cleaned: 1, failed: 0 });
  assert.equal(files.size, 0);
});

test("a failed upload can be retried and its partial files are deleted", async () => {
  const user = await owner();
  const thread = await chat(user.userId);
  duringPut = (key) => {
    if (key.endsWith("thumbnail.webp")) throw new Error("simulated write failure");
  };
  await assert.rejects(photos.store({ ...user, ...thread, photo: photo() }), code("STORAGE_FAILED"));
  duringPut = undefined;
  const { id } = await photos.store({ ...user, ...thread, photo: photo() });
  assert.deepEqual(await photos.cleanup(minutes(11)), { cleaned: 1, failed: 0 });
  assert.equal(files.size, 2, "the retried photo is kept");
  assert.ok([...files.keys()].every((key) => key.includes(id)));
});

test("a storage outage keeps the record so cleanup retries", async () => {
  const p = await storedPhoto();
  await chats.deleteChatConversation(p);
  failRemove = true;
  assert.deepEqual(await photos.cleanup(), { cleaned: 0, failed: 1 });
  assert.equal(await db.chat_photos.count(), 1);
  failRemove = false;
  assert.deepEqual(await photos.cleanup(minutes(11)), { cleaned: 1, failed: 0 });
  assert.equal(files.size, 0);
});

test("overlapping cleanup runs delete each photo once", async () => {
  const p = await storedPhoto();
  await chats.deleteChatConversation(p);
  const runs = await Promise.all([photos.cleanup(), photos.cleanup(), photos.cleanup()]);
  assert.equal(runs.reduce((n, run) => n + run.cleaned, 0), 1);
  assert.equal(files.size, 0);
});

test("the daily limit counts photo reads, even with no photo stored", async () => {
  const user = await owner();
  const thread = await chat(user.userId);
  const pricing = await db.credit_pricing_versions.findFirstOrThrow({ where: { model: "gpt-6.2-sol" } });
  const reads = (count, data = {}) => db.chatbot_usage_events.createMany({
    data: Array.from({ length: count }, () => ({
      request_id: randomUUID(), user_id: user.userId, environment: "test",
      model: "gpt-5.6-luna", status: "completed", photo_pricing_version_id: pricing.id, ...data })) });
  const allowed = () => photos.assertAllowed({ ...user, ...thread, bytes: 1 });
  await reads(limits.readsPerDay - 1);
  await reads(5, { created_at: new Date(Date.now() - 25 * 3600_000) });
  await reads(5, { photo_pricing_version_id: null });
  await allowed();
  await reads(1);
  await assert.rejects(allowed(), code("DAILY_LIMIT"));
  // The read that reached the limit can still have its own photo stored.
  await photos.store({ ...user, ...thread, photo: photo() });
});

test("chat and storage limits hold when photos arrive together", async () => {
  const user = await owner();
  const full = await chat(user.userId, limits.perConversation + 3);
  const results = await Promise.allSettled(full.messageIds.map((messageId) =>
    photos.store({ ...user, messageId, photo: photo() })));
  assert.equal(results.filter((r) => r.status === "fulfilled").length, limits.perConversation);
  for (const r of results.filter((r) => r.status === "rejected")) assert.equal(r.reason.code, "CONVERSATION_LIMIT");
  await assert.rejects(photos.assertAllowed({ ...user, ...full, bytes: 1 }), code("CONVERSATION_LIMIT"));

  await db.chat_photos.updateMany({ data: { size_bytes: limits.accountBytes / limits.perConversation } });
  const next = await chat(user.userId);
  await assert.rejects(photos.store({ ...user, ...next, photo: photo() }), code("STORAGE_FULL"));
  // Deleting a chat frees its space without waiting for the cleanup job.
  await chats.deleteChatConversation({ ...user, ...full });
  await photos.store({ ...user, ...next, photo: photo() });
});

test("the table is closed to Supabase API roles", async () => {
  const [row] = await db.$queryRaw`SELECT relrowsecurity AS enabled FROM pg_class WHERE oid = 'public.chat_photos'::regclass`;
  assert.equal(row.enabled, true);
});

test("the link route checks sign-in, ownership and input, and never caches", async () => {
  const p = await storedPhoto();
  const other = await owner();
  const get = (userId, photoId = p.photoId, query = "") =>
    GET(new NextRequest(`http://localhost/api/chat/photos/${photoId}${query}`,
      { headers: userId ? { "x-fixture-user": String(userId) } : {} }),
      { params: Promise.resolve({ photoId }) });
  assert.equal((await get(undefined)).status, 401);
  assert.equal((await get(p.userId, "not-an-id")).status, 400);
  assert.equal((await get(p.userId, p.photoId, "?variant=original")).status, 400);
  const foreign = await get(other.userId);
  const missing = await get(p.userId, randomUUID());
  assert.equal(foreign.status, 404);
  assert.deepEqual(await foreign.json(), await missing.json(), "a stranger can't tell that it exists");

  // Signing happens locally, so fake credentials make a real link with no request.
  Object.assign(process.env, { R2_ACCOUNT_ID: "fixture", R2_ACCESS_KEY_ID: "fixture",
    R2_SECRET_ACCESS_KEY: "fixture-secret", R2_BUCKET: "meadtools-brew-images-nonproduction" });
  const ok = await get(p.userId, p.photoId, "?variant=thumbnail");
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cache-control"), "private, no-store");
  const link = new URL((await ok.json()).url);
  assert.ok(link.pathname.endsWith(`/development/chat-photos/${p.photoId}/thumbnail.webp`));
  assert.equal(link.searchParams.get("X-Amz-Expires"), "60");
  assert.ok(!link.href.includes("fixture-secret"));
  delete process.env.R2_BUCKET;
  assert.equal((await get(p.userId)).status, 503);
});
