import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  agentRules: false,
  turbopack: { root: __dirname },
  ...(process.env.NODE_ENV === "development" && process.env.CEYLON_MARKET_BROWSER_TEST === "1"
    ? { experimental: { testProxy: true } } : {}),
  async headers() {
    return [{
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
