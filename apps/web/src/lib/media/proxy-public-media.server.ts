import "server-only";

import {
  renderRequestId,
  requestIdHeader,
  responseRequestId,
  setUpstreamRequestId,
} from "@nextpress/shared/request-correlation";
import { writeServerLog } from "@nextpress/shared/server-logging";

import { publicApiOrigin } from "@/lib/content/public-api.server";

/**
 * Fetches a public media path from the API and hands a successful response to
 * `deliver`. Upstream failures and transport errors become stable 404/503
 * responses that keep the request correlation id.
 */
export async function proxyPublicMedia(
  request: Request,
  path: string,
  deliver: (response: Response, requestId: string) => Promise<Response>,
) {
  const requestId = renderRequestId(request.headers);
  const headers = new Headers();
  setUpstreamRequestId(headers, requestId);

  try {
    const response = await fetch(`${publicApiOrigin()}${path}`, {
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      headers,
      signal: AbortSignal.timeout(10_000),
    });

    const correlatedId = responseRequestId(response.headers, requestId);

    if (!response.ok) {
      if (response.status !== 404) {
        writeServerLog("web", "public.upstream.failed", {
          requestId,
          upstreamRequestId: correlatedId,
          operation: "public.media",
          code: "upstream",
          status: response.status,
        });
      }

      return new Response(null, {
        status: response.status === 404 ? 404 : 503,
        headers: { [requestIdHeader]: requestId },
      });
    }

    return await deliver(response, requestId);
  } catch {
    writeServerLog("web", "public.upstream.failed", {
      requestId,
      operation: "public.media",
      code: "transport",
      status: 503,
    });

    return new Response(null, {
      status: 503,
      headers: { [requestIdHeader]: requestId },
    });
  }
}
