import "server-only";

import {
  newRequestId,
  requestIdHeader,
} from "@nextpress/shared/request-correlation";
import {
  writeServerLog,
  type FailureCode,
} from "@nextpress/shared/server-logging";

import {
  forwardedResponseHeaders,
  upstreamRequestHeaders,
  upstreamTimeoutMs,
} from "./upstream-headers.server";

export function apiOrigin(): string {
  const value = process.env.API_INTERNAL_ORIGIN;

  if (!value && process.env.NODE_ENV === "production") {
    throw new Error("API_INTERNAL_ORIGIN is required");
  }

  const url = new URL(value ?? "http://localhost:49102");

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("API_INTERNAL_ORIGIN must be a fixed HTTP origin");
  }

  return url.origin;
}

export async function forwardApiRequest(request: Request): Promise<Response> {
  const incoming = new URL(request.url);

  if (
    !incoming.pathname.startsWith("/api/") &&
    !incoming.pathname.startsWith("/api-docs/")
  ) {
    return Response.json({ error: "Not Found" }, { status: 404 });
  }

  const requestId = newRequestId();
  const headers = upstreamRequestHeaders(request, requestId);
  const deadline = AbortSignal.timeout(
    upstreamTimeoutMs(request.method, incoming.pathname),
  );
  const signal = AbortSignal.any([request.signal, deadline]);
  let failureCode: FailureCode = "configuration";

  try {
    const target = new URL(apiOrigin());
    target.pathname = incoming.pathname;
    target.search = incoming.search;
    failureCode = "transport";

    const upstream = await fetchUpstream(request, target, headers, signal);

    const { headers: responseHeaders, correlatedId } = forwardedResponseHeaders(
      upstream,
      requestId,
    );

    if (upstream.status >= 500) {
      writeServerLog("admin", "admin.upstream.failed", {
        requestId,
        upstreamRequestId: correlatedId,
        operation: "forward",
        code: "upstream",
        status: upstream.status,
      });
    }

    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (error) {
    return forwardFailureResponse({
      request,
      requestId,
      signal,
      deadline,
      failureCode,
      error,
    });
  }
}

// A caller that cancelled is not an upstream failure; a deadline is reported as a timeout.
function forwardFailureResponse({
  request,
  requestId,
  signal,
  deadline,
  failureCode,
  error,
}: {
  request: Request;
  requestId: string;
  signal: AbortSignal;
  deadline: AbortSignal;
  failureCode: FailureCode;
  error: unknown;
}) {
  const fetchAborted =
    failureCode === "transport" && signal.aborted && error === signal.reason;
  const callerCancelled =
    fetchAborted &&
    request.signal.aborted &&
    signal.reason === request.signal.reason;

  if (!callerCancelled) {
    writeServerLog("admin", "admin.upstream.failed", {
      requestId,
      operation: "forward",
      code:
        fetchAborted && signal.reason === deadline.reason
          ? "timeout"
          : failureCode,
      status: 502,
    });
  }

  return Response.json(
    { error: "API unavailable" },
    {
      status: 502,
      headers: {
        "Cache-Control": "private, no-store",
        [requestIdHeader]: requestId,
      },
    },
  );
}

// Bodies stream through unchanged; only GET and HEAD are sent without one.
function fetchUpstream(
  request: Request,
  target: URL,
  headers: Headers,
  signal: AbortSignal,
) {
  const hasBody = !["GET", "HEAD"].includes(request.method);

  return fetch(target, {
    method: request.method,
    headers,
    body: hasBody ? request.body : undefined,
    ...(hasBody ? { duplex: "half" } : {}),
    cache: "no-store",
    redirect: "manual",
    signal,
  });
}
