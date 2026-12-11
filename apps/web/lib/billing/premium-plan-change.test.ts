import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

for (const interval of ["month", "year"]) {
  test(`${interval} plan switches anchor the new billing cycle at the paid-period boundary`, () => {
    const result = spawnSync(process.execPath, [
      "--conditions=react-server", "--import", "tsx",
      fileURLToPath(new URL("./fixtures/premium-plan-change.mjs", import.meta.url)),
      interval,
    ], {
      cwd: fileURLToPath(new URL("../../", import.meta.url)),
      env: {
        PATH: process.env.PATH,
        NODE_ENV: "test",
        DATABASE_URL: "postgresql://fixture:fixture@127.0.0.1:1/fixture",
        STRIPE_SECRET_KEY: "sk_test_offline_fixture",
        STRIPE_WEBHOOK_SECRET: "whsec_offline_fixture",
        STRIPE_PREMIUM_PRICE_ID: "price_month",
        STRIPE_PREMIUM_ANNUAL_PRICE_ID: "price_year",
        PREMIUM_ACCESS_ENABLED: "true",
        PREMIUM_SUBSCRIPTIONS_ENABLED: "true",
        PREMIUM_ANNUAL_SUBSCRIPTIONS_ENABLED: "true",
        TSX_TSCONFIG_PATH: fileURLToPath(new URL("../../tsconfig.json", import.meta.url)),
      },
      encoding: "utf8", timeout: 20_000,
    });
    assert.equal(result.status, 0, result.stderr || result.stdout || result.error?.message);
  });
}
