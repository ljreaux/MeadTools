import { Prisma } from "@prisma/client";
import prisma from "../prisma";
import {
  commentPageOrderBy,
  commentPageQuery,
  splitCommentPage
} from "../comment-page-cursor";
import { logRecipeActivity } from "./activityEmailUpdates";

function sanitizeRating(n: number): 1 | 2 | 3 | 4 | 5 {
  const r = Math.round(Number(n));
  if (r < 1 || r > 5) throw new Error("Invalid recipe rating (must be 1–5).");
  return r as 1 | 2 | 3 | 4 | 5;
}

export async function setRating(input: {
  recipe_id: number;
  user_id: number;
  rating: number;
}) {
  const { recipe_id, user_id } = input;
  const userRating = sanitizeRating(input.rating);

  const [, agg, count] = await prisma.$transaction([
    prisma.recipe_ratings.upsert({
      where: { recipe_id_user_id: { recipe_id, user_id } },
      update: { rating: userRating },
      create: { recipe_id, user_id, rating: userRating }
    }),
    prisma.recipe_ratings.aggregate({
      where: { recipe_id },
      _avg: { rating: true }
    }),
    prisma.recipe_ratings.count({
      where: { recipe_id }
    })
  ]);

  const averageRating = Number((agg._avg.rating ?? 0).toFixed(2));
  const numberOfRatings = count;

  // 🔹 Fetch username for the activity log
  const rater = await prisma.users.findUnique({
    where: { id: user_id },
    select: { public_username: true }
  });

  // 🔹 Log daily activity (for the summary email)
  logRecipeActivity({
    recipeId: recipe_id,
    event: {
      type: "rating",
      rating: userRating,
      userId: user_id,
      username: rater?.public_username ?? null,
      createdAt: new Date().toISOString()
    }
  }).catch((err) =>
    console.error("Failed to log recipe rating activity:", err)
  );

  return {
    recipe_id,
    averageRating,
    numberOfRatings,
    userRating
  };
}
const MAX_COMMENT_LENGTH = 10_000;

type CreateCommentInput = {
  recipe_id: number; // FK -> recipes.id
  user_id: number; // FK -> users.id (provided by the route after auth)
  comment: string; // markdown text
  parent_id?: string | null; // FK -> comments.id (uuid) for replies
  /** The new comment's ID from the client; sending it again returns that comment. */
  id?: string;
};

/** The client's comment ID belongs to another comment, or to a deleted one. */
export class CommentIdConflictError extends Error {
  constructor() {
    super("Comment ID is already in use");
    this.name = "CommentIdConflictError";
  }
}

type CreatedComment = {
  id: string; // uuid
  recipe_id: number;
  user_id: number;
  parent_id: string | null;
  comment: string;
  created_at: Date;
  updated_at: Date;
};

function sanitizeBody(raw: unknown): string {
  if (typeof raw !== "string") throw new Error("Comment must be a string.");
  const trimmed = raw.trim();
  if (!trimmed) throw new Error("Comment cannot be empty.");
  if (trimmed.length > MAX_COMMENT_LENGTH) {
    throw new Error(`Comment exceeds ${MAX_COMMENT_LENGTH} characters.`);
  }
  return trimmed;
}

/**
 * Helper: map DB author shape -> public shape used by the UI
 */
type DbAuthor = {
  public_username: string | null;
  google_avatar_url: string | null;
  show_google_avatar: boolean;
  active: boolean;
} | null;

function toPublicAuthor(author: DbAuthor) {
  if (!author) return null;
  return {
    public_username: author.active ? author.public_username : null,
    active: author.active,
    avatarUrl:
      author.show_google_avatar && author.google_avatar_url && author.active
        ? author.google_avatar_url
        : null
  };
}

/**
 * Helper: if deleted_at is set, blank the comment text before sending to client.
 * Keeps original text in DB but never exposes it via API.
 */
function maskCommentForDeleted<
  T extends { comment: string; deleted_at: Date | null }
>(row: T): T {
  if (!row.deleted_at) return row;
  return {
    ...row,
    comment: ""
  };
}

export async function createComment(
  input: CreateCommentInput
): Promise<CreatedComment> {
  const { recipe_id, user_id } = input;
  const parent_id = input.parent_id ?? null;
  const comment = sanitizeBody(input.comment);

  // Validate references
  const [recipe, user, parent] = await Promise.all([
    prisma.recipes.findUnique({
      where: { id: recipe_id },
      select: { id: true }
    }),
    prisma.users.findUnique({
      where: { id: user_id },
      select: {
        id: true,
        public_username: true // ⬅️ grab this if you want it in the activity log
      }
    }),
    parent_id
      ? prisma.comments.findUnique({
          where: { id: parent_id },
          select: { id: true, recipe_id: true, deleted_at: true }
        })
      : Promise.resolve(null)
  ]);

  if (!recipe) throw new Error("Recipe not found.");
  if (!user) throw new Error("User not found.");

  if (parent) {
    if (parent.recipe_id !== recipe_id) {
      throw new Error("Reply must reference a comment on the same recipe.");
    }
    if (parent.deleted_at) {
      throw new Error("Cannot reply to a deleted comment.");
    }
  }

  const select = {
    id: true,
    recipe_id: true,
    user_id: true,
    parent_id: true,
    comment: true,
    created_at: true,
    updated_at: true
  } as const;

  // A retry after a lost reply returns the comment already posted, with any
  // change made to its text since, and adds no second activity email entry.
  const posted = async () => {
    if (!input.id) return null;
    const existing = await prisma.comments.findUnique({
      where: { id: input.id },
      select: { ...select, deleted_at: true }
    });
    if (!existing) return null;
    if (
      existing.user_id !== user_id ||
      existing.recipe_id !== recipe_id ||
      existing.parent_id !== parent_id ||
      existing.deleted_at
    ) {
      throw new CommentIdConflictError();
    }
    const { deleted_at: _deletedAt, ...unchanged } = existing;
    if (existing.comment === comment) return unchanged;
    return prisma.comments.update({
      where: { id: existing.id },
      data: { comment },
      select
    });
  };

  const earlier = await posted();
  if (earlier) return earlier;

  let created: CreatedComment;
  try {
    created = await prisma.comments.create({
      data: { id: input.id, recipe_id, user_id, parent_id, comment },
      select
    });
  } catch (error) {
    // The first request finished in between.
    const isDuplicate =
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002";
    const first = isDuplicate ? await posted() : null;
    if (!first) throw error;
    return first;
  }

  const MAX_SNIPPET_LEN = 200;
  const snippet =
    comment.length > MAX_SNIPPET_LEN
      ? comment.slice(0, MAX_SNIPPET_LEN).trimEnd() + "…"
      : comment;

  logRecipeActivity({
    recipeId: recipe_id,
    event: {
      type: "comment",
      commentId: created.id,
      snippet,
      userId: user_id,
      username: user.public_username ?? null,
      createdAt: created.created_at.toISOString()
    }
  }).catch((err) => console.error("Failed to log recipe daily activity:", err));

  // Immediately return comment
  return created;
}

export async function updateComment(input: {
  id: string;
  user_id: number;
  comment: string;
}): Promise<CreatedComment> {
  const { id, user_id } = input;
  const comment = sanitizeBody(input.comment);

  // Make sure comment exists, belongs to user, and is not deleted
  const existing = await prisma.comments.findUnique({
    where: { id },
    select: {
      id: true,
      user_id: true,
      deleted_at: true,
      recipe_id: true,
      parent_id: true,
      comment: true,
      created_at: true,
      updated_at: true
    }
  });

  if (!existing) {
    throw new Error("Comment not found.");
  }

  if (existing.user_id !== user_id) {
    throw new Error("You can only edit your own comments.");
  }

  if (existing.deleted_at) {
    throw new Error("Cannot edit a deleted comment.");
  }

  const updated = await prisma.comments.update({
    where: { id },
    data: { comment },
    select: {
      id: true,
      recipe_id: true,
      user_id: true,
      parent_id: true,
      comment: true,
      created_at: true,
      updated_at: true
    }
  });

  return updated;
}

export async function deleteComment(input: {
  id: string;
  user_id: number; // the ID of the user making the request
  isAdmin?: boolean; // <-- NEW optional flag
}): Promise<{ id: string; deleted_at: Date | null }> {
  const { id, user_id, isAdmin = false } = input;

  const existing = await prisma.comments.findUnique({
    where: { id },
    select: {
      id: true,
      user_id: true,
      deleted_at: true
    }
  });

  if (!existing) {
    throw new Error("Comment not found.");
  }

  // 🔐 Only block deletion if the user is NOT an admin AND does not own the comment
  if (!isAdmin && existing.user_id !== user_id) {
    throw new Error("You can only delete your own comments.");
  }

  // Idempotent: already deleted
  if (existing.deleted_at) {
    return { id: existing.id, deleted_at: existing.deleted_at };
  }

  const deleted = await prisma.comments.update({
    where: { id },
    data: { deleted_at: new Date() },
    select: {
      id: true,
      deleted_at: true
    }
  });

  return deleted;
}

type RootCommentRow = {
  id: string;
  recipe_id: number;
  user_id: number;
  parent_id: null;
  comment: string;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
  reply_count: number;
  author: {
    public_username: string | null;
    avatarUrl: string | null;
    active: boolean;
  } | null;
};

export async function listRootCommentsForRecipe(opts: {
  recipe_id: number;
  limit?: number; // default 20
  cursor?: string | null; // comment.id
  order?: "asc" | "desc"; // default "asc"
}): Promise<{
  data: RootCommentRow[];
  nextCursor: string | null;
  totalCount: number;
}> {
  const { recipe_id, cursor = null, limit = 20, order = "asc" } = opts;

  // We include deleted roots so the UI can show "deleted" placeholders.
  const where = {
    recipe_id,
    parent_id: null as null
  };

  const [fetched, totalCount] = await Promise.all([
    prisma.comments.findMany({
      where,
      ...commentPageQuery(cursor, limit),
      orderBy: commentPageOrderBy(order),
      select: {
        id: true,
        recipe_id: true,
        user_id: true,
        parent_id: true,
        comment: true,
        created_at: true,
        updated_at: true,
        deleted_at: true,
        _count: { select: { replies: true } }, // reply_count
        author: {
          select: {
            public_username: true,
            google_avatar_url: true,
            show_google_avatar: true,
            active: true
          }
        }
      }
    }),
    prisma.comments.count({ where })
  ]);

  const { rows: raw, nextCursor } = splitCommentPage(fetched, limit);

  const data: RootCommentRow[] = raw.map((c) => {
    const masked = maskCommentForDeleted(c);

    return {
      id: masked.id,
      recipe_id: masked.recipe_id,
      user_id: masked.user_id,
      parent_id: null,
      comment: masked.comment,
      created_at: masked.created_at,
      updated_at: masked.updated_at,
      deleted_at: masked.deleted_at,
      reply_count: c._count.replies,
      author: toPublicAuthor(c.author)
    };
  });

  return { data, nextCursor, totalCount };
}

type ReplyRow = {
  id: string;
  recipe_id: number;
  user_id: number;
  parent_id: string;
  comment: string;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
  reply_count: number;
  author: {
    public_username: string | null;
    avatarUrl: string | null;
  } | null;
};

export async function listRepliesForParent(opts: {
  recipe_id: number;
  parent_id: string;
  limit?: number;
  cursor?: string | null;
  order?: "asc" | "desc";
}): Promise<{
  data: ReplyRow[];
  nextCursor: string | null;
  totalCount: number;
}> {
  const {
    recipe_id,
    parent_id,
    cursor = null,
    limit = 20,
    order = "asc"
  } = opts;

  const where = {
    recipe_id,
    parent_id
  };

  const [fetched, totalCount] = await Promise.all([
    prisma.comments.findMany({
      where,
      ...commentPageQuery(cursor, limit),
      orderBy: commentPageOrderBy(order),
      select: {
        id: true,
        recipe_id: true,
        user_id: true,
        parent_id: true,
        comment: true,
        created_at: true,
        updated_at: true,
        deleted_at: true,
        _count: { select: { replies: true } }, // 👈 add this
        author: {
          select: {
            public_username: true,
            google_avatar_url: true,
            show_google_avatar: true,
            active: true
          }
        }
      }
    }),
    prisma.comments.count({ where })
  ]);

  const { rows: raw, nextCursor } = splitCommentPage(fetched, limit);

  const data: ReplyRow[] = raw.map((c) => ({
    id: c.id,
    recipe_id: c.recipe_id,
    user_id: c.user_id,
    parent_id: c.parent_id!, // non-null by where
    comment: c.comment,
    created_at: c.created_at,
    updated_at: c.updated_at,
    deleted_at: c.deleted_at,
    reply_count: c._count.replies, // 👈 here
    author: c.author
      ? {
          public_username: c.author.active ? c.author.public_username : null,
          avatarUrl:
            c.author.show_google_avatar &&
            c.author.google_avatar_url &&
            c.author.active
              ? c.author.google_avatar_url
              : null
        }
      : null
  }));

  return { data, nextCursor, totalCount };
}
