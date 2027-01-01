-- Self-service account deletion (#669). Deleted accounts keep an anonymized
-- users row (deleted_at set) so kept billing records and kept public recipes
-- still have an owner. Confirmation links store only the token's SHA-256.
ALTER TABLE "users" ADD COLUMN "deleted_at" TIMESTAMPTZ(6);

CREATE TABLE "account_deletion_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" INTEGER NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "keep_public_recipes" BOOLEAN NOT NULL DEFAULT false,
    "password_fingerprint" VARCHAR(64),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    CONSTRAINT "account_deletion_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "account_deletion_requests_token_hash_key" ON "account_deletion_requests"("token_hash");
CREATE INDEX "account_deletion_requests_user_id_created_at_idx" ON "account_deletion_requests"("user_id", "created_at");

ALTER TABLE "account_deletion_requests" ADD CONSTRAINT "account_deletion_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "account_deletion_requests" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "account_deletion_requests" FROM PUBLIC;
DO $$
DECLARE api_role TEXT;
BEGIN
  FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.account_deletion_requests FROM %I', api_role);
  END LOOP;
END;
$$;
