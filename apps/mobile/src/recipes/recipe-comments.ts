import type { RecipeCommentListItemResponse } from "@meadtools/api-contract/contracts";

/** The web's comment box limit. */
export const COMMENT_MAX_LENGTH = 2000;

/** Replies nest up to three levels under a top-level comment, as on the web. */
export const COMMENT_MAX_DEPTH = 3;

export type CommentOrder = "asc" | "desc";

/** Every comment and reply list of a recipe, so a change reloads them all. */
export const recipeCommentsKey = (recipeId: number) => ["recipe-comments", recipeId] as const;

export function canReplyAtDepth(depth: number) {
  return depth < COMMENT_MAX_DEPTH;
}

/** Edited when saved again after posting; a deleted comment shows only its placeholder. */
export function commentEdited(comment: Pick<RecipeCommentListItemResponse, "created_at" | "updated_at" | "deleted_at">) {
  return !comment.deleted_at && Date.parse(comment.updated_at) !== Date.parse(comment.created_at);
}

export function commentAuthorName(comment: Pick<RecipeCommentListItemResponse, "author">, anonymous: string) {
  return comment.author?.public_username?.trim() || anonymous;
}

/** Why a comment can't be posted yet, or null when it can. */
export function commentDraftProblem(text: string): "empty" | "tooLong" | null {
  const trimmed = text.trim();
  if (!trimmed) return "empty";
  return trimmed.length > COMMENT_MAX_LENGTH ? "tooLong" : null;
}
