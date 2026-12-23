import "server-only";

import {
  requestIdHeader,
  requestSignatureHeader,
  responseRequestId,
  setUpstreamRequestId,
} from "@nextpress/shared/request-correlation";

// Only these client headers reach the API. Host and proxy trust headers are never forwarded.
const forwardedRequestHeaders = [
  "cookie",
  "origin",
  "referer",
  "content-type",
  "accept",
  "authorization",
];

// Uploads and execution batches get longer budgets; everything else uses the default.
export function upstreamTimeoutMs(method: string, pathname: string) {
  if (method === "POST" && pathname === "/api/media") {
    return 80000;
  }

  return method === "POST" && pathname === "/api/private-drafts/execute"
    ? 65000
    : 30000;
}

export function upstreamRequestHeaders(request: Request, requestId: string) {
  const headers = new Headers();
  setUpstreamRequestId(headers, requestId);

  for (const name of forwardedRequestHeaders) {
    const value = request.headers.get(name);

    if (value !== null) {
      headers.set(name, value);
    }
  }

  return headers;
}

// Hop-by-hop fields and the metadata of the original encoded body do not belong to the forwarded response.
const hopByHopResponseFields = [
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "connection",
  "keep-alive",
  "proxy-connection",
  "te",
  "trailer",
  "upgrade",
  requestSignatureHeader,
];

// Upstream cookies are copied one by one, unless the upstream declares them hop-by-hop.
export function forwardedResponseHeaders(
  upstream: Response,
  requestId: string,
) {
  const headers = new Headers(upstream.headers);
  const connectionFields = (headers.get("connection") ?? "")
    .split(",")
    .map((field) => field.trim().toLowerCase())
    .filter((field) => /^[!#$%&'*+.^_`|~0-9a-z-]+$/.test(field));
  headers.delete("set-cookie");

  if (!connectionFields.includes("set-cookie")) {
    for (const cookie of upstream.headers.getSetCookie()) {
      headers.append("set-cookie", cookie);
    }
  }

  for (const name of [...connectionFields, ...hopByHopResponseFields]) {
    headers.delete(name);
  }

  const correlatedId = responseRequestId(headers, requestId);
  headers.set(requestIdHeader, correlatedId);
  headers.set("Cache-Control", "private, no-store");

  return { headers, correlatedId };
}
