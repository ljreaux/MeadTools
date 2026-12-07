import assert from "node:assert/strict";
import test from "node:test";
import {
  type CommentOrder,
  commentPageOrderBy,
  commentPageQuery,
  splitCommentPage
} from "./comment-page-cursor";

type Row = { id: string; created_at: number };

// Two pairs share a timestamp, so the id tiebreak matters.
const rows: Row[] = [
  { id: "c", created_at: 1 },
  { id: "a", created_at: 2 },
  { id: "e", created_at: 2 },
  { id: "b", created_at: 3 },
  { id: "g", created_at: 4 },
  { id: "d", created_at: 4 },
  { id: "f", created_at: 5 }
];

// Mirrors Prisma's findMany for { orderBy, cursor, skip, take } on one table.
function findMany(order: CommentOrder, args: ReturnType<typeof commentPageQuery>) {
  const sign = order === "asc" ? 1 : -1;
  const sorted = [...rows].sort(
    (x, y) =>
      sign * (x.created_at - y.created_at) || sign * x.id.localeCompare(y.id)
  );
  let start = 0;
  if ("cursor" in args && args.cursor) {
    const id = args.cursor.id;
    start = sorted.findIndex((r) => r.id === id) + (args.skip ?? 0);
  }
  return sorted.slice(start, start + args.take);
}

function readAll(order: CommentOrder, limit: number) {
  const seen: string[] = [];
  let cursor: string | null = null;
  for (let pages = 0; pages < 20; pages++) {
    const page: { rows: Row[]; nextCursor: string | null } = splitCommentPage(
      findMany(order, commentPageQuery(cursor, limit)),
      limit
    );
    seen.push(...page.rows.map((r) => r.id));
    if (!page.nextCursor) return seen;
    cursor = page.nextCursor;
  }
  throw new Error("paging did not finish");
}

test("comment paging returns every comment once in both orders", () => {
  const asc = ["c", "a", "e", "b", "d", "g", "f"];
  for (const limit of [1, 2, 3, 6, 7, 10]) {
    assert.deepEqual(readAll("asc", limit), asc, `asc, limit ${limit}`);
    assert.deepEqual(
      readAll("desc", limit),
      [...asc].reverse(),
      `desc, limit ${limit}`
    );
  }
});

test("the next cursor is the last comment on the page", () => {
  const page = splitCommentPage(rows.slice(0, 3), 2);
  assert.deepEqual(page.rows.map((r) => r.id), ["c", "a"]);
  assert.equal(page.nextCursor, "a");
  assert.equal(splitCommentPage(rows.slice(0, 2), 2).nextCursor, null);
});

test("comment paging orders by time, then id", () => {
  assert.deepEqual(commentPageOrderBy("desc"), [
    { created_at: "desc" },
    { id: "desc" }
  ]);
  assert.deepEqual(commentPageQuery(null, 5), { take: 6 });
  assert.deepEqual(commentPageQuery("a", 5), {
    take: 6,
    cursor: { id: "a" },
    skip: 1
  });
});
