import { embedFrameOrigins } from "@nextpress/shared/embeds";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  livePreviewFrameAncestors,
  livePreviewSecurityHeaders,
  previewAdminOrigin,
  webSecurityHeaders,
} from "./headers";
import nextConfig from "../../../next.config";

function headerValues(headers: { key: string; value: string }[]) {
  return Object.fromEntries(headers.map(({ key, value }) => [key, value]));
}

describe("public web HTTP security policy", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("keeps the static configuration off the Live Preview route", async () => {
    const routes = await nextConfig.headers?.();

    expect(routes?.map((route) => route.source)).toEqual([
      "/((?!live-preview$).*)",
    ]);
    expect(routes?.[0]?.headers).toEqual(webSecurityHeaders(false));
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it("frames Live Preview only from the configured Admin origin", () => {
    const headers = headerValues(
      livePreviewSecurityHeaders(true, {
        NODE_ENV: "production",
        PREVIEW_ADMIN_ORIGIN: "https://admin.example.test/path",
      }),
    );
    const policy = headers["Content-Security-Policy"];

    expect(policy.split("; ")).toContain(
      "frame-ancestors https://admin.example.test",
    );
    expect(policy).toContain("img-src 'self' blob:");
    expect(headers["X-Frame-Options"]).toBeUndefined();
    expect(headers["Strict-Transport-Security"]).toBe("max-age=31536000");
  });

  it("denies Live Preview framing when no Admin origin is configured", () => {
    expect(
      livePreviewFrameAncestors({
        NODE_ENV: "production",
        PREVIEW_ADMIN_ORIGIN: "",
      }),
    ).toBe("frame-ancestors 'none'");
    expect(livePreviewFrameAncestors({ NODE_ENV: "test" })).toBe(
      "frame-ancestors 'none'",
    );
  });

  it.each([
    "*",
    "https://*.example.test",
    "ftp://admin.example.test",
    "https://user:secret@admin.example.test",
    "not a url",
    "http://admin.example.test",
  ])("denies framing for invalid or insecure production origin %s", (value) => {
    expect(
      livePreviewFrameAncestors({
        NODE_ENV: "production",
        PREVIEW_ADMIN_ORIGIN: value,
      }),
    ).toBe("frame-ancestors 'none'");
  });

  it("rejects an invalid origin when validated", () => {
    expect(() =>
      previewAdminOrigin({
        NODE_ENV: "production",
        PREVIEW_ADMIN_ORIGIN: "https://user:secret@admin.example.test",
      }),
    ).toThrow("Invalid Live Preview Admin origin");
  });

  it("allows plain HTTP for loopback Admin origins in production builds", () => {
    expect(
      previewAdminOrigin({
        NODE_ENV: "production",
        PREVIEW_ADMIN_ORIGIN: "http://localhost:49201",
      }),
    ).toBe("http://localhost:49201");
  });

  it("uses only the local Admin origin as the development fallback", () => {
    expect(previewAdminOrigin({ NODE_ENV: "development" })).toBe(
      "http://localhost:49101",
    );
    expect(livePreviewFrameAncestors({ NODE_ENV: "development" })).toBe(
      "frame-ancestors http://localhost:49101",
    );
  });

  it("limits sources to the current static frontend and denies framing", () => {
    const headers = headerValues(webSecurityHeaders(true));
    const policy = headers["Content-Security-Policy"];

    for (const directive of [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "script-src-attr 'none'",
      "style-src 'self'",
      "style-src-attr 'unsafe-inline'",
      "img-src 'self'",
      "font-src 'self'",
      "connect-src 'self'",
      `frame-src ${embedFrameOrigins.join(" ")}`,
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
    ]) {
      expect(policy.split("; ")).toContain(directive);
    }

    // A bare https: scheme source would allow every HTTPS host; exact provider origins are allowed.
    expect(policy).not.toMatch(/unsafe-eval|\*|https:(?!\/\/)|data:|blob:/);
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Permissions-Policy"]).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
    expect(headers["Strict-Transport-Security"]).toBe("max-age=31536000");
  });

  it("permits local development without HTTPS upgrades or HSTS", () => {
    const headers = headerValues(webSecurityHeaders(false));
    expect(headers["Strict-Transport-Security"]).toBeUndefined();
    expect(headers["Content-Security-Policy"]).toContain("'unsafe-eval'");
    expect(headers["Content-Security-Policy"]).toContain("ws: wss:");
    expect(headers["Content-Security-Policy"]).not.toContain(
      "upgrade-insecure-requests",
    );
  });
});
