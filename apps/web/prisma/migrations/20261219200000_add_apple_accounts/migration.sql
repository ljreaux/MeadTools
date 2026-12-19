-- Sign in with Apple links (#659). The encrypted refresh token lets account
-- deletion revoke the person's Apple sign-in (#669).
CREATE TABLE "apple_accounts" (
    "user_id" INTEGER NOT NULL,
    "apple_sub" VARCHAR(255) NOT NULL,
    "refresh_token_encrypted" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "apple_accounts_pkey" PRIMARY KEY ("user_id")
);

CREATE UNIQUE INDEX "apple_accounts_apple_sub_key" ON "apple_accounts"("apple_sub");

ALTER TABLE "apple_accounts" ADD CONSTRAINT "apple_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "apple_accounts" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "apple_accounts" FROM PUBLIC;
DO $$
DECLARE api_role TEXT;
BEGIN
  FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.apple_accounts FROM %I', api_role);
  END LOOP;
END;
$$;
