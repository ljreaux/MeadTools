import assert from "node:assert/strict";
import test from "node:test";

import {
  COMMENT_MAX_LENGTH,
  canReplyAtDepth,
  commentAuthorName,
  commentDraftProblem,
  commentEdited
} from "../src/recipes/recipe-comments";

test("replies nest three levels under a top-level comment", () => {
  assert.deepEqual([0, 1, 2, 3].map(canReplyAtDepth), [true, true, true, false]);
});

test("a comment saved again after posting is edited; a deleted one is not marked", () => {
  const posted = "2026-12-06T10:00:00.000Z";
  assert.equal(commentEdited({ created_at: posted, updated_at: posted, deleted_at: null }), false);
  assert.equal(commentEdited({ created_at: posted, updated_at: "2026-12-06T10:05:00.000Z", deleted_at: null }), true);
  assert.equal(
    commentEdited({ created_at: posted, updated_at: "2026-12-06T10:05:00.000Z", deleted_at: "2026-12-06T10:05:00.000Z" }),
    false
  );
});

test("brewers without a public username show as Anonymous", () => {
  assert.equal(commentAuthorName({ author: { public_username: "larry_r", avatarUrl: null } }, "Anonymous"), "larry_r");
  assert.equal(commentAuthorName({ author: { public_username: "  ", avatarUrl: null } }, "Anonymous"), "Anonymous");
  assert.equal(commentAuthorName({ author: null }, "Anonymous"), "Anonymous");
});

test("a comment needs text and stays within the web's 2,000 characters", () => {
  assert.equal(commentDraftProblem("  \n "), "empty");
  assert.equal(commentDraftProblem(" Lovely mead "), null);
  assert.equal(commentDraftProblem("a".repeat(COMMENT_MAX_LENGTH)), null);
  assert.equal(commentDraftProblem("a".repeat(COMMENT_MAX_LENGTH + 1)), "tooLong");
});
