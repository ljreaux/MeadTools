import { createRecipeCommentRequestBodySchema } from "@meadtools/api-contract";
import { CommentIdConflictError, createComment } from "@/lib/db/comments";
import { verifyUser } from "@/lib/userAccessFunctions";
import { NextRequest, NextResponse } from "next/server";

/**
 * Create recipe comment
 * @description Adds a comment or reply to a recipe as the authenticated user. Sending the same client_comment_id again returns the comment already posted.
 * @pathParams RecipePathParams
 * @body CreateRecipeCommentRequestBody
 * @response 201:CreateRecipeCommentResponse
 * @responseSet none
 * @add 400:CreateRecipeCommentValidationErrorResponse
 * @add 401:AuthenticatedRouteErrorResponse
 * @add 404:AuthenticatedRouteErrorResponse
 * @add 409:RecipeCommentIdConflictErrorResponse
 * @add 500:CreateRecipeCommentFailureErrorResponse
 * @auth BearerAuth
 * @tag Recipes
 * @openapi
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userOrResponse = await verifyUser(req);
    if (userOrResponse instanceof NextResponse) {
      return userOrResponse;
    }

    const { id } = await context.params;
    const recipe_id = Number(id);

    if (isNaN(recipe_id)) {
      return NextResponse.json({ error: "Invalid recipe ID" }, { status: 400 });
    }

    const body = await req.json();
    if (!body.comment) {
      return NextResponse.json(
        { error: "Comment text is required" },
        { status: 400 }
      );
    }

    const clientCommentId =
      createRecipeCommentRequestBodySchema.shape.client_comment_id.safeParse(
        body.client_comment_id
      );
    if (!clientCommentId.success) {
      return NextResponse.json(
        { error: "Invalid client_comment_id" },
        { status: 400 }
      );
    }

    const comment = await createComment({
      recipe_id,
      user_id: userOrResponse,
      comment: body.comment,
      parent_id: body.parent_id ?? null,
      id: clientCommentId.data
    });

    return NextResponse.json({ comment }, { status: 201 });
  } catch (error: any) {
    if (error instanceof CommentIdConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Error adding comment:", error.message);
    return NextResponse.json(
      { error: "Failed to add comment" },
      { status: 500 }
    );
  }
}
