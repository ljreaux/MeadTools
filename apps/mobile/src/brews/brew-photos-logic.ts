import { MeadToolsApiError } from "@meadtools/api-client";
import { brewImageErrorResponseSchema } from "@meadtools/api-contract/brew-images";
import { BREW_IMAGE_LIMITS as limits, BrewImageError, type BrewImageErrorCode } from "@meadtools/brew-domain/images";

/** The largest base64 body the server accepts for one upload. */
export const MAX_UPLOAD_BASE64 = Math.ceil(limits.uploadBytes / 3) * 4;

/** Qualities tried in order, like the web, until the photo fits the upload limit. */
export const UPLOAD_QUALITIES = [0.85, 0.7, 0.5] as const;

export type PickedPhoto = {
  width: number;
  height: number;
  /** Bytes, when the system reports it. */
  fileSize?: number | null;
};

/** The size a photo is resized to: its longest edge at most the display edge, never enlarged. */
export function uploadSize(photo: Pick<PickedPhoto, "width" | "height">) {
  const ratio = Math.min(1, limits.displayEdge / Math.max(photo.width, photo.height));
  return {
    width: Math.max(1, Math.round(photo.width * ratio)),
    height: Math.max(1, Math.round(photo.height * ratio))
  };
}

/**
 * Checks a picked photo against the web's limits before any work, then
 * encodes it at decreasing quality until it fits. `encode` resizes and
 * encodes the photo as JPEG at a quality, returning base64. (The server
 * re-encodes every photo to WebP, so JPEG only affects the upload size.)
 */
export async function preparePhotoUpload(
  photo: PickedPhoto,
  encode: (size: { width: number; height: number }, quality: number) => Promise<string | null | undefined>
) {
  if (!(photo.width > 0) || !(photo.height > 0)) throw new BrewImageError("INVALID_IMAGE");
  if (typeof photo.fileSize === "number" && photo.fileSize > limits.originalBytes) {
    throw new BrewImageError("IMAGE_TOO_LARGE");
  }
  if (photo.width * photo.height > limits.maxPixels) throw new BrewImageError("IMAGE_TOO_LARGE");
  const size = uploadSize(photo);
  for (const quality of UPLOAD_QUALITIES) {
    const base64 = await encode(size, quality);
    if (!base64) throw new BrewImageError("INVALID_IMAGE");
    if (base64.length <= MAX_UPLOAD_BASE64) return { content_type: "image/jpeg" as const, base64 };
  }
  throw new BrewImageError("IMAGE_TOO_LARGE");
}

/** The web's error code for a failure, so Mobile shows the same message. */
export function photoErrorCode(error: unknown): BrewImageErrorCode {
  if (error instanceof BrewImageError) return error.code;
  if (error instanceof MeadToolsApiError) {
    const parsed = brewImageErrorResponseSchema.safeParse(error.body);
    if (parsed.success) return parsed.data.code;
  }
  return "UPLOAD_FAILED";
}

/**
 * What the photo section may do. Uploads need Premium and connected
 * storage; choosing a cover needs Premium; removing photos and the cover
 * stays allowed after Premium ends, as on the web.
 */
export function photoAccess(input: { canUpload: boolean; canSetCover: boolean; imageCount: number }) {
  return {
    canUpload: input.canUpload && input.imageCount < limits.perBrew,
    atLimit: input.canUpload && input.imageCount >= limits.perBrew,
    premiumRequired: !input.canUpload && !input.canSetCover,
    /** Premium is active but uploads are off (storage not connected). */
    uploadsUnavailable: !input.canUpload && input.canSetCover,
    canSetCover: input.canSetCover
  };
}
