import { defineConfig } from "@playwright/test";

import marketConfig from "./playwright.market.config";

export default defineConfig({
  ...marketConfig,
  testDir: "./tests/portfolio-assistance",
  projects: [{ name: "portfolio-assistance-chromium" }],
  outputDir: "tests/products/test-results/portfolio-assistance",
});
