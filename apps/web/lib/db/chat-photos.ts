import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { BREW_IMAGE_LIMITS } from "@meadtools/brew-domain/images";
import {
  ChatPhotoError,
  checkChatPhotoAllowance,
} from "@meadtools/chat-domain";
import {
  brewImageStorageEnvironment,
  createR2ImageStorage,
  type BrewImageStorage,
} from "@/lib/brews/imageStorage";
import prisma from "@/lib/prisma";

type Tx = Prisma.TransactionClient;

/** Longer than any request that could still be writing a photo's files. */
const WRITER_LEASE_MS = 10 * 60_000;
const DAY_MS = 86_400_000;

export type PreparedChatPhoto = {
  image: Buffer;
  thumbnail: Buffer;
  width: number;
  height: number;
};

export type StoredChatPhoto = { id: string; width: number; height: number };

/**
 * Private photos on chat messages. Only the owner can read one, and only while
 * its chat exists and hasn't expired. Nothing has to queue a removal: deleting
 * a message clears `message_id`, and `cleanup` deletes the files of any photo
 * without a message.
 */
export function createChatPhotoService(
  options: {
    database?: PrismaClient;
    storage?: () => BrewImageStorage;
  } = {},
) {
  const db = options.database ?? prisma;
  const storage = options.storage ?? createR2ImageStorage;

  async function usage(
    tx: Tx,
    userId: number,
    conversationId: string,
    now: Date,
  ) {
    // Reads are counted from billing records, so photos that were turned away
    // or deleted still count toward the day.
    const [stored, conversationPhotos, readsToday] = await Promise.all([
      tx.chat_photos.aggregate({
        where: { user_id: userId, message_id: { not: null } },
        _sum: { size_bytes: true },
      }),
      tx.chat_photos.count({
        where: {
          user_id: userId,
          message: { conversation_id: conversationId },
        },
      }),
      tx.chatbot_usage_events.count({
        where: {
          user_id: userId,
          created_at: { gt: new Date(now.getTime() - DAY_MS) },
          photo_pricing_version_id: { not: null },
        },
      }),
    ]);
    return {
      storedBytes: stored._sum.size_bytes ?? 0,
      conversationPhotos,
      readsToday,
    };
  }

  /** Call before paying to read a photo. Throws the limit that was reached. */
  async function assertAllowed(options: {
    userId: number;
    conversationId: string;
    bytes: number;
    now?: Date;
  }): Promise<void> {
    const now = options.now ?? new Date();
    checkChatPhotoAllowance({
      ...(await usage(db, options.userId, options.conversationId, now)),
      bytes: options.bytes,
      beforeRead: true,
    });
  }

  /** Stores one photo on the owner's message. */
  async function store(options: {
    userId: number;
    messageId: string;
    photo: PreparedChatPhoto;
    now?: Date;
  }): Promise<StoredChatPhoto> {
    const now = options.now ?? new Date();
    const { photo } = options;
    const bytes = photo.image.length + photo.thumbnail.length;
    // Fail before creating a row if storage isn't configured.
    const files = storage();
    const id = randomUUID();
    const prefix = `${brewImageStorageEnvironment()}/chat-photos/${id}`;
    const image_key = `${prefix}/image.webp`;
    const thumbnail_key = `${prefix}/thumbnail.webp`;

    await db.$transaction(async (tx) => {
      // Serializes the allowance check across the owner's chats.
      const owners = await tx.$queryRaw<
        Array<{ id: number }>
      >`SELECT id FROM users WHERE id = ${options.userId} AND active = true FOR NO KEY UPDATE`;
      const message = await tx.chat_messages.findFirst({
        where: {
          id: options.messageId,
          role: "user",
          conversation: { user_id: options.userId, expires_at: { gt: now } },
        },
        select: { conversation_id: true, photo: { select: { id: true } } },
      });
      if (!owners.length || !message) throw new ChatPhotoError("NOT_FOUND");
      if (message.photo) throw new ChatPhotoError("ALREADY_ATTACHED");
      checkChatPhotoAllowance({
        ...(await usage(tx, options.userId, message.conversation_id, now)),
        bytes,
        beforeRead: false,
      });
      await tx.chat_photos.create({
        data: {
          id,
          message_id: options.messageId,
          user_id: options.userId,
          status: "pending",
          image_key,
          thumbnail_key,
          width: photo.width,
          height: photo.height,
          size_bytes: bytes,
          cleanup_after: new Date(now.getTime() + WRITER_LEASE_MS),
        },
      });
    });

    try {
      await files.put(image_key, photo.image);
      await files.put(thumbnail_key, photo.thumbnail);
      const ready = await db.chat_photos.updateMany({
        // The chat may have been deleted during the upload.
        where: { id, status: "pending", message_id: { not: null } },
        data: { status: "ready" },
      });
      if (!ready.count) throw new ChatPhotoError("NOT_FOUND");
    } catch (error) {
      // A timed-out write may still arrive, so leave the files to `cleanup`.
      // Releasing the message lets it be attached again.
      await db.chat_photos.updateMany({
        where: { id, status: "pending" },
        data: { status: "deleting", message_id: null },
      });
      if (error instanceof ChatPhotoError) throw error;
      throw new ChatPhotoError("STORAGE_FAILED");
    }
    return { id, width: photo.width, height: photo.height };
  }

  /** A short-lived link, checked against the owner on every request. */
  async function signedRead(options: {
    userId: number;
    photoId: string;
    variant: "image" | "thumbnail";
    now?: Date;
  }): Promise<{ url: string; expires_at: string }> {
    const photo = await db.chat_photos.findFirst({
      where: {
        id: options.photoId,
        user_id: options.userId,
        status: "ready",
        user: { active: true },
        message: {
          conversation: {
            user_id: options.userId,
            expires_at: { gt: options.now ?? new Date() },
          },
        },
      },
    });
    if (!photo) throw new ChatPhotoError("NOT_FOUND");
    // Measured before signing, so the stated expiry is never too late.
    const expires = Date.now() + BREW_IMAGE_LIMITS.urlSeconds * 1000;
    return {
      url: await storage().signedRead(
        options.variant === "thumbnail" ? photo.thumbnail_key : photo.image_key,
      ),
      expires_at: new Date(expires).toISOString(),
    };
  }

  /**
   * Deletes the files of photos that have lost their message or whose owner is
   * inactive, then the row. A failure keeps the row, so the next run retries.
   */
  async function cleanup(
    now = new Date(),
  ): Promise<{ cleaned: number; failed: number }> {
    const due: Prisma.chat_photosWhereInput = {
      OR: [
        {
          status: { in: ["pending", "deleting"] },
          cleanup_after: { lte: now },
        },
        {
          status: "ready",
          OR: [{ message_id: null }, { user: { active: false } }],
        },
      ],
    };
    const candidates = await db.chat_photos.findMany({
      where: due,
      orderBy: { cleanup_after: "asc" },
      take: 50,
    });
    let cleaned = 0;
    let failed = 0;
    const deadline = Date.now() + 20_000;
    for (const photo of candidates) {
      if (Date.now() > deadline) break;
      try {
        // Rechecked in the claim, so overlapping runs can't both take it.
        const claimed = await db.chat_photos.updateMany({
          where: { AND: [{ id: photo.id }, due] },
          data: {
            status: "deleting",
            cleanup_after: new Date(now.getTime() + WRITER_LEASE_MS),
          },
        });
        if (!claimed.count) continue;
        const files = storage();
        await files.remove(photo.image_key);
        await files.remove(photo.thumbnail_key);
        await db.chat_photos.deleteMany({
          where: { id: photo.id, status: "deleting" },
        });
        cleaned += 1;
      } catch {
        failed += 1;
      }
    }
    return { cleaned, failed };
  }

  return { assertAllowed, store, signedRead, cleanup };
}
