import { afterEach, expect, test, vi } from "vitest";

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

test("both editions and chat can use the configured local backend origin", async () => {
  vi.stubEnv("VITE_MEADTOOLS_API_URL", "http://localhost:3000/");
  const { apiBaseUrl } = await import("../src/lib/api");
  expect(apiBaseUrl).toBe("http://localhost:3000");
});

test("unconfigured builds retain the production backend", async () => {
  vi.stubEnv("VITE_MEADTOOLS_API_URL", "");
  const { apiBaseUrl } = await import("../src/lib/api");
  expect(apiBaseUrl).toBe("https://meadtools.com");
});
