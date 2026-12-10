import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/market",
  testMatch: "**/*.spec.ts",
  projects: [{ name: "market-chromium" }],
  workers: 1,
  timeout: 90_000,
  reporter: "list",
  outputDir: "tests/products/test-results/market-intelligence",
  use: { baseURL: "http://localhost:3000", browserName: "chromium", serviceWorkers: "block" },
  webServer: {
    command: "node ./node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3000",
    port: 3000,
    timeout: 90_000,
    reuseExistingServer: false,
    env: {
      CEYLON_MARKET_BROWSER_TEST: "1",
      CEYLON_API_ORIGIN: "http://127.0.0.1:8000",
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_CEYLON_LOCAL_AUTH: "1",
      NEXT_PUBLIC_LOCAL_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_LOCAL_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_browser_fixture",
    },
  },
});
