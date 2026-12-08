import { defineConfig } from "@playwright/test";
import production from "./playwright.config";

if (process.env.CEYLON_PRODUCTS_BROWSER !== "1") {
  throw new Error("Use the local disposable product browser runner.");
}

export default defineConfig({
  ...production,
  testDir: "./tests/products",
  projects: [{ name: "local-products-chromium" }],
  webServer: undefined,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  reporter: "list",
  outputDir: "tests/products/test-results/live",
  use: {
    ...production.use,
    baseURL: "http://localhost:3000",
    viewport: { width: 1440, height: 1000 },
    colorScheme: "light",
    actionTimeout: 15_000,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
});
