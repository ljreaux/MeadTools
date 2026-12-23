import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCronRequest } from "@/lib/cron/authorize-cron";
import { createBrewImageService } from "@/lib/db/brew-images";
import { createChatPhotoService } from "@/lib/db/chat-photos";
export const runtime = "nodejs";
export const maxDuration = 60;
/**
 * Deletes stored files for removed brew, recipe and chat photos.
 * Internal maintenance is excluded from public OpenAPI.
 */
export async function GET(req: NextRequest) {
  if (!isAuthorizedCronRequest(req.headers.get("authorization")))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    // Both always run, so a problem with one can't hold up the other.
    const [brews, chats] = await Promise.allSettled([
      createBrewImageService().cleanup(),
      createChatPhotoService().cleanup(),
    ]);
    if (brews.status === "rejected" || chats.status === "rejected")
      throw new Error("Image cleanup failed");
    if (brews.value.failed)
      console.error("Brew image cleanup needs retry:", brews.value.failed);
    if (chats.value.failed)
      console.error("Chat photo cleanup needs retry:", chats.value.failed);
    return NextResponse.json({ ...brews.value, chatPhotos: chats.value }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "Brew image cleanup failed" },
      { status: 500 },
    );
  }
}
