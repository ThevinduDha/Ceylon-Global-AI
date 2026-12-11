import { defineConfig } from "@playwright/test";

import marketConfig from "./playwright.market.config";

export default defineConfig({
  ...marketConfig,
  testDir: "./tests/consultant",
  projects: [{ name: "consultant-chromium" }],
  outputDir: "tests/products/test-results/export-consultant",
  use: { ...marketConfig.use, actionTimeout: 10_000 },
});
