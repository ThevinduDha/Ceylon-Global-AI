import { defineConfig } from "@playwright/test";
import readinessConfig from "./playwright.readiness.config";

const port = Number(process.env.CEYLON_READINESS_BROWSER_PORT ?? 3000);
const server = Array.isArray(readinessConfig.webServer) ? readinessConfig.webServer[0] : readinessConfig.webServer;

export default defineConfig({
  ...readinessConfig,
  testDir: "./tests/dashboards",
  outputDir: "test-results/h7-4-7-review",
  projects: [
    { name: "mobile-375", use: { viewport: { width: 375, height: 900 }, hasTouch: true, isMobile: true } },
    { name: "tablet-768", use: { viewport: { width: 768, height: 1024 }, hasTouch: true } },
    { name: "desktop-1440", use: { viewport: { width: 1440, height: 1000 } } },
  ],
  use: { ...readinessConfig.use, baseURL: `http://localhost:${port}`, reducedMotion: "reduce" },
  webServer: process.env.H7_DASHBOARD_EXTERNAL_SERVER === "1" ? undefined : {
    ...server,
    command: `node ./node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port ${port}`,
    port,
    env: { ...server?.env, CEYLON_LOCAL_ACTOR_ACCESS: "true", CEYLON_ISOLATED_BROWSER_BUILD: "dashboard" },
  },
});
