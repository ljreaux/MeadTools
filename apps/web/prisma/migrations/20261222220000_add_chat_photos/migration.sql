-- Private photos attached to hosted chat messages (#585). Deleting a message
-- by any route, including cascades, clears message_id in the same statement.
-- The row then remains as the record that its files still need deleting.
CREATE TABLE "chat_photos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "message_id" UUID,
    "user_id" INTEGER NOT NULL,
    "status" VARCHAR(16) NOT NULL,
    "image_key" TEXT NOT NULL,
    "thumbnail_key" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "cleanup_after" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "chat_photos_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chat_photos_status_check" CHECK ("status" IN ('pending', 'ready', 'deleting')),
    CONSTRAINT "chat_photos_size_check" CHECK ("size_bytes" > 0)
);

CREATE UNIQUE INDEX "chat_photos_message_id_key" ON "chat_photos"("message_id");
CREATE INDEX "chat_photos_user_id_idx" ON "chat_photos"("user_id");
CREATE INDEX "chat_photos_status_cleanup_after_idx" ON "chat_photos"("status", "cleanup_after");

ALTER TABLE "chat_photos" ADD CONSTRAINT "chat_photos_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "chat_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- A user row can't disappear while files still need deleting.
ALTER TABLE "chat_photos" ADD CONSTRAINT "chat_photos_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "chat_photos" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "chat_photos" FROM PUBLIC;
DO $$
DECLARE api_role TEXT;
BEGIN
  FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.chat_photos FROM %I', api_role);
  END LOOP;
END;
$$;
