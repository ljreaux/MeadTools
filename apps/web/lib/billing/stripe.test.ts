import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

for (const scenario of ["diagnostics", "dispute-links", "webhook"]) {
  test(`Stripe ${scenario} regression with offline services`, () => {
    const result = spawnSync(process.execPath, [
      "--conditions=react-server", "--import", "tsx",
      fileURLToPath(new URL("./fixtures/stripe-diagnostics.mjs", import.meta.url)),
      scenario,
    ], {
      cwd: fileURLToPath(new URL("../../", import.meta.url)),
      env: {
        PATH: process.env.PATH,
        NODE_ENV: "test",
        DATABASE_URL: "postgresql://fixture:fixture@127.0.0.1:1/fixture",
        STRIPE_SECRET_KEY: "sk_test_offline_fixture",
        STRIPE_WEBHOOK_SECRET: "whsec_offline_fixture",
        TSX_TSCONFIG_PATH: fileURLToPath(new URL("../../tsconfig.json", import.meta.url)),
      },
      encoding: "utf8", timeout: 20_000,
    });
    assert.equal(result.status, 0, result.stderr || result.stdout || result.error?.message);
  });
}
