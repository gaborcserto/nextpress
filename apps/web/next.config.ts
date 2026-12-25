import { loadRootEnvironment } from "@nextpress/shared/root-environment";
import path from "path";

import {
  previewAdminOrigin,
  webSecurityHeaders,
} from "./src/lib/security/headers";

import type { NextConfig } from "next";

const monorepoRoot = path.resolve(__dirname, "..", "..");

// Web reads only these variables. Database and authentication secrets stay out of its process.
loadRootEnvironment({
  root: monorepoRoot,
  scope: [
    "SITE_URL",
    "API_INTERNAL_ORIGIN",
    "PREVIEW_ADMIN_ORIGIN",
    "NEXTPRESS_REQUEST_CORRELATION_SECRET",
  ],
});
const nextConfig: NextConfig = {
  agentRules: false,
  distDir: process.env.NEXTPRESS_E2E === "1" ? ".next-e2e" : ".next",
  poweredByHeader: false,
  skipTrailingSlashRedirect: true,
  output: "standalone",
  // Media authorization is checked on every delivery, including after unpublishing.
  images: { localPatterns: [], remotePatterns: [] },
  async headers() {
    // Validated here so a malformed Admin origin fails the build; proxy.ts applies the Live Preview framing at run time.
    previewAdminOrigin();

    return [
      {
        source: "/((?!live-preview$).*)",
        headers: webSecurityHeaders(process.env.NODE_ENV === "production"),
      },
    ];
  },
  turbopack: {
    root: monorepoRoot,
  },
  outputFileTracingRoot: monorepoRoot,
};

export default nextConfig;
