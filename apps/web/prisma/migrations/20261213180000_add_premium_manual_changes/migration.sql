CREATE TABLE "premium_manual_changes" (
  "operation_id" UUID NOT NULL PRIMARY KEY,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "actor_user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "action" VARCHAR(16) NOT NULL CHECK ("action" IN ('grant', 'extend', 'revoke')),
  "reason" VARCHAR(500) NOT NULL CHECK (length(trim("reason")) > 0),
  "request" JSONB NOT NULL,
  "before" JSONB NOT NULL,
  "after" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "premium_manual_changes_user_id_created_at_idx" ON "premium_manual_changes"("user_id", "created_at");
ALTER TABLE "premium_manual_changes" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "premium_manual_changes" FROM PUBLIC;
DO $$
DECLARE api_role TEXT;
BEGIN
  FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.premium_manual_changes FROM %I', api_role);
  END LOOP;
END;
$$;

CREATE FUNCTION prevent_premium_manual_change_rewrite() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Premium manual decisions are append-only';
END;
$$;
CREATE TRIGGER premium_manual_changes_immutable BEFORE UPDATE OR DELETE ON "premium_manual_changes"
FOR EACH ROW EXECUTE FUNCTION prevent_premium_manual_change_rewrite();
