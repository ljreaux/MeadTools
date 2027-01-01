-- The photo reader's notes on a user's chat message (#585). Null means no
-- photo was sent; an empty object means it was sent but couldn't be read.
ALTER TABLE "chat_messages" ADD COLUMN "photo_notes" JSONB;

-- Whether chat accepts photos. Admins change it in Admin > Chat access.
ALTER TABLE "chat_access_settings" ADD COLUMN "photos_enabled" BOOLEAN NOT NULL DEFAULT false;
