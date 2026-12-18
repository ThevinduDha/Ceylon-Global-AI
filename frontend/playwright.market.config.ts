import { defineConfig } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";

const port = Number(process.env.CEYLON_MARKET_BROWSER_PORT ?? 3000);
if (port !== 3000) {
  const directory = "tests/products/test-results";
  const config = directory + "/readiness-tsconfig.json";
  if (!existsSync(config)) {
    mkdirSync(directory, { recursive: true });
    writeFileSync(config, JSON.stringify({
      extends: "../../../tsconfig.json", compilerOptions: { baseUrl: "../../..", paths: { "@/*": ["src/*"] } },
    }));
  }
}

export default defineConfig({
  testDir: "./tests/market",
  testMatch: "**/*.spec.ts",
  projects: [{ name: "market-chromium" }],
  workers: 1,
  timeout: 90_000,
  reporter: "list",
  outputDir: "tests/products/test-results/market-intelligence",
  use: { baseURL: `http://localhost:${port}`, browserName: "chromium", serviceWorkers: "block" },
  webServer: {
    command: `node ./node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port ${port}`,
    port,
    timeout: 90_000,
    reuseExistingServer: false,
    env: {
      CEYLON_MARKET_BROWSER_TEST: "1",
      CEYLON_API_ORIGIN: "http://127.0.0.1:8000",
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_CEYLON_LOCAL_AUTH: "1",
      NEXT_PUBLIC_LOCAL_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_LOCAL_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_browser_fixture",
      ...(port !== 3000 && { CEYLON_READINESS_BROWSER_TEST: "1", CEYLON_ISOLATED_BROWSER_BUILD: "market" }),
    },
  },
});
