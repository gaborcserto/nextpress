import { embedFrameOrigins } from "@nextpress/shared/embeds";

export function previewAdminOrigin() {
  const configured = process.env.PREVIEW_ADMIN_ORIGIN;
  const candidate =
    configured ||
    (process.env.NODE_ENV === "development" ? "http://localhost:49101" : "");

  if (!candidate) {
    return "";
  }

  const url = new URL(candidate);

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  ) {
    throw new Error("Invalid Live Preview Admin origin");
  }

  return url.origin;
}

export function webSecurityHeaders(production: boolean) {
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
    "frame-ancestors 'none'",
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
