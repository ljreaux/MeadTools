-- Normal activation is controlled by BJCP_CHAT_ENABLED. Keep the database row
-- as an immediate emergency shutoff, without requiring a second launch step.
BEGIN;

ALTER TABLE "bjcp_chat_control" ALTER COLUMN "enabled" SET DEFAULT true;
UPDATE "bjcp_chat_control" SET "enabled" = true WHERE "id" = true;

COMMIT;
