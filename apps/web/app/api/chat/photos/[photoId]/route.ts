import { NextRequest, NextResponse } from "next/server";
import { ChatPhotoError } from "@meadtools/chat-domain";
import {
  chatPhotoAccessQuerySchema,
  chatPhotoPathParamsSchema,
} from "@meadtools/api-contract/chat";
import { requireChatbotUser } from "@/lib/ai/chat-access";
import { createChatPhotoService } from "@/lib/db/chat-photos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const photos = createChatPhotoService();
const headers = { "Cache-Control": "private, no-store" };

type RouteContext = { params: Promise<{ photoId: string }> };

/**
 * Get temporary access to a photo in one of your chats.
 * @description Checks ownership on every request, then returns a private URL valid for 60 seconds. Photos stop being available when their chat is deleted or expires. Use variant=thumbnail for previews. Do not store or publicly cache URLs.
 * @pathParams ChatPhotoPathParams
 * @queryParams ChatPhotoAccessQuery
 * @response 200:ChatPhotoAccessResponse
 * @responseSet none
 * @add 400:ChatConversationErrorResponse
 * @add 401:ChatConversationErrorResponse
 * @add 403:ChatConversationErrorResponse
 * @add 404:ChatConversationErrorResponse
 * @add 503:ChatConversationErrorResponse
 * @auth BearerAuth
 * @tag Chat
 * @openapi
 */
export async function GET(request: NextRequest, context: RouteContext) {
  const access = await requireChatbotUser(request);
  if (access instanceof NextResponse) return access;
  const path = chatPhotoPathParamsSchema.safeParse(await context.params);
  const query = chatPhotoAccessQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  if (!path.success || !query.success) {
    return NextResponse.json(
      { error: "Invalid chat photo request." },
      { status: 400, headers },
    );
  }
  try {
    return NextResponse.json(
      await photos.signedRead({
        userId: access.userId,
        photoId: path.data.photoId,
        variant: query.data.variant,
      }),
      { headers },
    );
  } catch (error) {
    if (error instanceof ChatPhotoError && error.code === "NOT_FOUND") {
      return NextResponse.json(
        { error: "This photo is not available." },
        { status: 404, headers },
      );
    }
    // Storage errors and signed URLs can contain credentials: never log them.
    return NextResponse.json(
      { error: "Photos are temporarily unavailable." },
      { status: 503, headers },
    );
  }
}
