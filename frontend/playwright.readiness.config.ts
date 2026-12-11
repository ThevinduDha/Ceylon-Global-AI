import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { defineConfig } from "@playwright/test";
import marketConfig from "./playwright.market.config";

const port = Number(process.env.CEYLON_READINESS_BROWSER_PORT ?? 3000);
const server = Array.isArray(marketConfig.webServer) ? marketConfig.webServer[0] : marketConfig.webServer;
const browserArtifacts = "tests/products/test-results";
const testTypes = browserArtifacts + "/readiness-tsconfig.json";
if (!existsSync(testTypes)) {
  mkdirSync(browserArtifacts, { recursive: true });
  writeFileSync(testTypes, JSON.stringify({
    extends: "../../../tsconfig.json", compilerOptions: { baseUrl: "../../..", paths: { "@/*": ["src/*"] } },
  }));
}

export default defineConfig({
  ...marketConfig,
  testDir: "./tests/readiness",
  projects: [{ name: "readiness-chromium" }],
  outputDir: "tests/products/test-results/export-readiness",
  use: { ...marketConfig.use, baseURL: `http://localhost:${port}`, actionTimeout: 10_000 },
  webServer: {
    ...server,
    command: `node ./node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port ${port}`,
    port,
    env: { ...server?.env, CEYLON_READINESS_BROWSER_TEST: "1" },
  },
});
