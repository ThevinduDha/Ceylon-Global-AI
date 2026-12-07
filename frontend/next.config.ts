import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  agentRules: false,
  turbopack: { root: __dirname },
};

export default createNextIntlPlugin()(nextConfig);
