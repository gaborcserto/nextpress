import { embedFrameOrigins } from "@nextpress/shared/embeds";
import { parseExactOrigin } from "@nextpress/shared/exact-origin";

/**
 * The exact Admin origin that may frame Live Preview. Empty when unset; throws when a value is set
 * but is not an exact origin for this environment.
 */
export function previewAdminOrigin(
  environment: NodeJS.ProcessEnv = process.env,
) {
  const production = environment.NODE_ENV === "production";
  const candidate =
    environment.PREVIEW_ADMIN_ORIGIN ||
    (environment.NODE_ENV === "development" ? "http://localhost:49101" : "");

  if (!candidate) {
    return "";
  }

  try {
    return parseExactOrigin(candidate, { production });
  } catch {
    throw new Error("Invalid Live Preview Admin origin");
  }
}

/**
 * The frame-ancestors directive for Live Preview. Missing or invalid configuration denies framing
 * rather than widening it, so a misconfigured deployment shows an unavailable preview.
 */
export function livePreviewFrameAncestors(
  environment: NodeJS.ProcessEnv = process.env,
) {
  try {
    const origin = previewAdminOrigin(environment);

    return origin ? `frame-ancestors ${origin}` : "frame-ancestors 'none'";
  } catch {
    return "frame-ancestors 'none'";
  }
}

export function webSecurityHeaders(
  production: boolean,
  frameAncestors = "frame-ancestors 'none'",
) {
  // Only the provider origins that embeds can load are allowed; every other frame stays blocked.
  const policy = [
    "default-src 'self'",
    // This public app renders dynamically at request time. Next.js emits inline
    // hydration scripts, so the policy allows them. Keep this exception separate
    // from admin's nonce policy; it does not prevent inline script injection.
    `script-src 'self' 'unsafe-inline'${production ? "" : " 'unsafe-eval'"}`,
    "script-src-attr 'none'",
    production ? "style-src 'self'" : "style-src 'self' 'unsafe-inline'",
    // Next/Image emits inline image style attributes in the current page.
    "style-src-attr 'unsafe-inline'",
    "img-src 'self'",
    "font-src 'self'",
    `connect-src 'self'${production ? "" : " ws: wss:"}`,
    `frame-src ${embedFrameOrigins.join(" ")}`,
    frameAncestors,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    ...(production ? ["upgrade-insecure-requests"] : []),
  ].join("; ");

  return [
    { key: "Content-Security-Policy", value: policy },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=()",
    },
    ...(production
      ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]
      : []),
  ];
}

/**
 * Live Preview is the only public page Admin may frame. It replaces the default framing denial with
 * the configured Admin origin, drops X-Frame-Options (which would contradict it), and allows the
 * blob: images the editor draws.
 */
export function livePreviewSecurityHeaders(
  production: boolean,
  environment: NodeJS.ProcessEnv = process.env,
) {
  return webSecurityHeaders(production, livePreviewFrameAncestors(environment))
    .filter((header) => header.key !== "X-Frame-Options")
    .map((header) =>
      header.key === "Content-Security-Policy"
        ? {
            ...header,
            value: header.value.replace(
              "img-src 'self'",
              "img-src 'self' blob:",
            ),
          }
        : header,
    );
}
