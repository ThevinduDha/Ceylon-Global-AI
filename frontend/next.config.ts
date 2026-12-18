import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const readinessBrowser = process.env.NODE_ENV === "development" && process.env.CEYLON_READINESS_BROWSER_TEST === "1";
const browserArtifacts = "tests/products/test-results";
const isolatedBrowser = process.env.CEYLON_ISOLATED_BROWSER_BUILD;
const browserBuild = isolatedBrowser === "market" || isolatedBrowser === "dashboard" || isolatedBrowser === "reports" ? isolatedBrowser : "readiness";

const nextConfig: NextConfig = {
  agentRules: false,
  poweredByHeader: false,
  serverExternalPackages: ["playwright", "playwright-core", "@sparticuz/chromium"],
  outputFileTracingIncludes: {
    "/api/reports": [
      "./node_modules/@sparticuz/chromium/bin/**/*",
      "./node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2",
      "./node_modules/@fontsource-variable/noto-sans-sinhala/files/noto-sans-sinhala-sinhala-wght-normal.woff2",
      "./node_modules/@fontsource-variable/noto-sans-tamil/files/noto-sans-tamil-tamil-wght-normal.woff2",
    ],
    "/api/marketplace/report": [
      "./node_modules/@sparticuz/chromium/bin/**/*",
      "./node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2",
      "./node_modules/@fontsource-variable/noto-sans-sinhala/files/noto-sans-sinhala-sinhala-wght-normal.woff2",
      "./node_modules/@fontsource-variable/noto-sans-tamil/files/noto-sans-tamil-tamil-wght-normal.woff2",
    ],
  },
  turbopack: { root: __dirname },
  ...(readinessBrowser ? {
    distDir: `${browserArtifacts}/${browserBuild}-next`, typescript: { tsconfigPath: `${browserArtifacts}/readiness-tsconfig.json` },
  } : {}),
  ...(process.env.NODE_ENV === "development" && process.env.CEYLON_MARKET_BROWSER_TEST === "1"
    ? { experimental: { testProxy: true, ...(readinessBrowser && { turbopackFileSystemCacheForDev: false }) } } : {}),
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    }, {
      source: "/:section(portals|login|register|verify-email|forgot-password|reset-password|account|onboarding|dashboard|artisan|buyer|operator|settings|products|portfolio|market-intelligence|export-consultant|export-readiness|orders)/:path*",
      headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" }],
    }, {
      source: "/showcase/:path*",
      headers: [
        { key: "Cache-Control", value: "no-store" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ],
    }];
  },
  images: {
    // Cover the desktop content width without jumping from 1200 to 1920.
    deviceSizes: [640, 750, 828, 1080, 1200, 1280, 1920, 2048, 3840],
  },
};

export default createNextIntlPlugin()(nextConfig);
