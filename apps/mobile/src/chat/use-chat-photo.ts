import { useState } from "react";
import { BrewImageError } from "@meadtools/brew-domain/images";
import {
  pickPhoto,
  type PhotoSource,
  type PreparedPhoto
} from "@/photos/pick-photo";

/** The photo waiting in a message box, and how it got there. */
export function useChatPhoto() {
  const [photo, setPhoto] = useState<PreparedPhoto>();
  const [preparing, setPreparing] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  async function pick(source: PhotoSource) {
    if (preparing) return;
    setErrorKey(null);
    try {
      const picked = await pickPhoto(source, () => setPreparing(true));
      if (picked === "denied") setErrorKey("mobileChat.cameraDenied");
      else if (picked) setPhoto(picked);
    } catch (error) {
      const tooLarge =
        error instanceof BrewImageError && error.code === "IMAGE_TOO_LARGE";
      setErrorKey(
        `chatbotTest.photo.errors.${tooLarge ? "PHOTO_TOO_LARGE" : "INVALID_PHOTO"}`
      );
    } finally {
      setPreparing(false);
    }
  }

  return {
    photo,
    setPhoto,
    preparing,
    errorKey,
    pick,
    remove: () => {
      setPhoto(undefined);
      setErrorKey(null);
    }
  };
}
export type ChatPhotoDraft = ReturnType<typeof useChatPhoto>;
