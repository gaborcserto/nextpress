import { loadRootEnvironment } from "@nextpress/shared/root-environment";
import path from "path";

import { adminSecurityHeaders } from "./src/lib/security/headers";

import type { NextConfig } from "next";

const monorepoRoot = path.resolve(__dirname, "..", "..");

// Admin reads only these variables. Database and authentication secrets stay out of its process.
loadRootEnvironment({
  root: monorepoRoot,
  scope: [
    "API_INTERNAL_ORIGIN",
    "NEXT_PUBLIC_PREVIEW_ORIGIN",
    "NEXTPRESS_REQUEST_CORRELATION_SECRET",
  ],
});
const nextConfig: NextConfig = {
  agentRules: false,
  distDir: process.env.NEXTPRESS_E2E === "1" ? ".next-e2e" : ".next",
  poweredByHeader: false,
  output: "standalone",
  // Media authorization is checked on every delivery, including after unpublishing.
  images: { localPatterns: [], remotePatterns: [] },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: adminSecurityHeaders(process.env.NODE_ENV === "production"),
      },
    ];
  },
  turbopack: {
    root: monorepoRoot,
  },
  outputFileTracingRoot: monorepoRoot,
};

export default nextConfig;
