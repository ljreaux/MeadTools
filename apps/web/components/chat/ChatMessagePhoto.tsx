"use client";

import { useState } from "react";
import Image from "next/image";
import { ImageOff } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { chatPhotoAccessResponseSchema } from "@meadtools/api-contract/chat";
import type { ChatMessagePhotoResponse } from "@meadtools/api-contract/contracts";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuthToken } from "@/hooks/auth/useAuthToken";

/** A saved photo, or the copy this browser has just sent. */
export type ChatMessagePhotoSource =
  | ChatMessagePhotoResponse
  | { status: "local"; src: string };

/** Links last 60 seconds, so one is only reused for less than that. */
function useChatPhotoUrl(
  photo: ChatMessagePhotoSource,
  variant: "image" | "thumbnail",
  enabled = true,
) {
  const token = useAuthToken();
  const id = photo.status === "saved" ? photo.id : undefined;
  return useQuery({
    queryKey: ["chat-photo", id, variant],
    queryFn: async () => {
      const response = await fetch(`/api/chat/photos/${id}?variant=${variant}`, {
        cache: "no-store",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!response.ok) throw new Error("This photo is not available.");
      return chatPhotoAccessResponseSchema.parse(await response.json()).url;
    },
    enabled: enabled && Boolean(id),
    staleTime: Infinity,
    gcTime: 45_000,
    retry: 1,
  });
}

export function ChatMessagePhoto({ photo }: { photo: ChatMessagePhotoSource }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [failedUrl, setFailedUrl] = useState<string>();
  const thumbnail = useChatPhotoUrl(photo, "thumbnail");
  const full = useChatPhotoUrl(photo, "image", open);
  const src = photo.status === "local" ? photo.src : thumbnail.data;
  const fullSrc = photo.status === "local" ? photo.src : full.data;

  if (
    photo.status === "not_saved" ||
    thumbnail.isError ||
    (src && failedUrl === src)
  ) {
    return (
      <p className="flex items-center gap-2 self-end rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
        <ImageOff aria-hidden="true" className="size-4 shrink-0" />
        {photo.status === "not_saved"
          ? t("chatbotTest.photo.notSaved")
          : t("chatbotTest.photo.unavailable")}
      </p>
    );
  }

  const size =
    photo.status === "saved"
      ? { width: photo.width, height: photo.height }
      : undefined;
  return (
    <>
      <button
        aria-label={t("chatbotTest.photo.open")}
        className="max-w-48 self-end overflow-hidden rounded-lg border bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        onClick={() => setOpen(true)}
        // Holds the photo's place, so the transcript doesn't jump as it loads.
        style={size ? { aspectRatio: `${size.width} / ${size.height}` } : undefined}
        type="button"
      >
        {src ? (
          <Image
            alt={t("chatbotTest.photo.alt")}
            className="max-h-64 w-auto object-contain"
            height={size?.height ?? 320}
            onError={() => setFailedUrl(src)}
            src={src}
            unoptimized
            width={size?.width ?? 320}
          />
        ) : (
          <span className="block h-full w-48 animate-pulse" />
        )}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t("chatbotTest.photo.alt")}</DialogTitle>
            <DialogDescription className="sr-only">
              {t("chatbotTest.photo.open")}
            </DialogDescription>
          </DialogHeader>
          {fullSrc ? (
            <Image
              alt={t("chatbotTest.photo.alt")}
              className="mx-auto max-h-[75dvh] w-auto object-contain"
              height={size?.height ?? 1600}
              src={fullSrc}
              unoptimized
              width={size?.width ?? 1600}
            />
          ) : (
            <p className="text-sm text-muted-foreground" role="status">
              {full.isError
                ? t("chatbotTest.photo.unavailable")
                : t("chatbotTest.photo.loading")}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
