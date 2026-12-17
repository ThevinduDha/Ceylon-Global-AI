import { defineConfig } from "@playwright/test";
import productionConfig from "./playwright.config";

// The local runner starts both servers and owns the disposable Auth fixtures.
if (process.env.CEYLON_ONBOARDING_BROWSER !== "1") {
  throw new Error("Use the local onboarding browser verification runner.");
}

export default defineConfig({
  ...productionConfig,
  testDir: "./tests/onboarding",
  projects: [{ name: "local-onboarding-chromium" }],
  webServer: undefined,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  reporter: "list",
  outputDir: "test-results/onboarding-live",
  use: {
    ...productionConfig.use,
    baseURL: "http://localhost:3000",
    viewport: { width: 1440, height: 900 },
    trace: "off",
    screenshot: "off",
    video: "off",
  },
});
