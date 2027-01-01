-- A turn may read one photo with a different model from the chat model. Its
-- tokens are kept apart because the chat loop rewrites the main totals after
-- each call, and because each model has its own price. The price version is
-- stored so recovery can settle an interrupted turn on its own.
ALTER TABLE "chatbot_usage_events"
  ADD COLUMN "photo_model" VARCHAR(255),
  ADD COLUMN "photo_pricing_version_id" UUID,
  ADD COLUMN "photo_request_id" TEXT,
  ADD COLUMN "photo_input_tokens" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "photo_cached_input_tokens" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "photo_output_tokens" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "chatbot_usage_events"
  ADD CONSTRAINT "chatbot_usage_events_photo_pricing_version_id_fkey"
  FOREIGN KEY ("photo_pricing_version_id") REFERENCES "credit_pricing_versions"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Immutable Sol snapshot; matches seed and sync-credit-pricing.
-- Never update a historical row used to settle prior usage.
INSERT INTO "credit_pricing_versions" (
  "provider", "model", "version",
  "uncached_input_picousd_per_million_tokens",
  "cached_input_picousd_per_million_tokens",
  "output_picousd_per_million_tokens", "effective_at"
)
VALUES (
  'openai', 'gpt-6.2-sol', 'openai-gpt-6.2-sol-standard-2026-12-22',
  2000000000000, 100000000000, 10000000000000,
  '2026-12-22T00:00:00.000Z'
)
ON CONFLICT ("provider", "model", "version") DO NOTHING;
