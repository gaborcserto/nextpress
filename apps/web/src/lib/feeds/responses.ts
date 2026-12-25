import { createHash } from "node:crypto";

import { PublicApiError } from "@/lib/content/public-api.server";

/**
 * A document response with a content-derived ETag. The body is never stamped with the request
 * time, so an unchanged document answers 304 and a changed one is always re-sent.
 */
export function documentResponse(
  request: Request,
  body: string,
  contentType: string,
): Response {
  const etag = `W/"${createHash("sha256").update(body).digest("base64url")}"`;
  const headers = {
    "Content-Type": `${contentType}; charset=utf-8`,
    "Cache-Control": "no-cache",
    ETag: etag,
    "X-Content-Type-Options": "nosniff",
  };

  if (ifNoneMatchMatches(request.headers.get("If-None-Match"), etag)) {
    return new Response(null, { status: 304, headers });
  }

  return new Response(body, { headers });
}

/** Weak comparison as RFC 9110 defines for If-None-Match: the opaque tag must match, ignoring W/. */
function ifNoneMatchMatches(header: string | null, etag: string): boolean {
  if (!header) {
    return false;
  }

  const tag = etag.replace(/^W\//, "");

  return header
    .split(",")
    .map((candidate) => candidate.trim().replace(/^W\//, ""))
    .some((candidate) => candidate === "*" || candidate === tag);
}

/** Plain-text status response; never cached, so a recovered upstream is reflected at once. */
export function unavailableResponse(
  status: 404 | 503,
  message: string,
): Response {
  return new Response(message, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}

/**
 * Upstream failures become 503 responses, as public pages do. A feed or sitemap is never replaced
 * by an empty document; other errors propagate so the framework reports them.
 */
export function upstreamFailureResponse(error: unknown): Response {
  if (error instanceof PublicApiError) {
    return unavailableResponse(503, "Service unavailable");
  }

  throw error;
}
