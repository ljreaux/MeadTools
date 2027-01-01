// Cursor paging for recipe comment lists. The cursor is the id of the last
// comment the caller already has; the next page starts right after it.

export type CommentOrder = "asc" | "desc";

// Ties on created_at are broken by id so a page boundary never moves.
export function commentPageOrderBy(order: CommentOrder) {
  return [{ created_at: order }, { id: order }];
}

// Fetch one extra row to learn whether another page exists.
export function commentPageQuery(cursor: string | null, limit: number) {
  return {
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {})
  };
}

export function splitCommentPage<T extends { id: string }>(
  rows: T[],
  limit: number
): { rows: T[]; nextCursor: string | null } {
  if (rows.length <= limit) return { rows, nextCursor: null };
  const page = rows.slice(0, limit);
  return { rows: page, nextCursor: page[page.length - 1]!.id };
}
