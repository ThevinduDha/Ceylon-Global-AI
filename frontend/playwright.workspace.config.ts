import { defineConfig } from "@playwright/test";
import productionConfig from "./playwright.config";

const baseURL = "http://127.0.0.1:3101";

export default defineConfig({
  ...productionConfig,
  testDir: "./tests/workspace",
  workers: 1,
  projects: [{ name: "workspace-chromium" }],
  use: { ...productionConfig.use, baseURL, viewport: { width: 1440, height: 900 } },
  outputDir: "test-results/workspace",
  reporter: "list",
  webServer: {
    command: "node ./node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3101",
    url: baseURL + "/design-system/workspace",
    reuseExistingServer: false,
    timeout: 60_000,
    env: { NEXT_TELEMETRY_DISABLED: "1", NEXT_PUBLIC_CEYLON_LOCAL_AUTH: "0" },
  },
});
