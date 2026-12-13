import {
  ImageVariantIdSchema,
  MediaIdSchema,
  MediaInputMimeSchema,
} from "@nextpress/shared/media";
import {
  renderRequestId,
  requestIdHeader,
  responseRequestId,
  setUpstreamRequestId,
} from "@nextpress/shared/request-correlation";
import { writeServerLog } from "@nextpress/shared/server-logging";

import { publicApiOrigin } from "@/lib/content/public-api.server";

/*
 * Derivatives are WebP. The API answers a missing thumbnail of a
 * thumbnail-sized image with its bounded canonical bytes, so only that preset
 * also accepts the supported source formats.
 */
function deliverableMime(variant: string, mime: string | null) {
  if (mime === "image/webp") {
    return mime;
  }

  const canonical = MediaInputMimeSchema.safeParse(mime);

  return variant === "thumbnail" && canonical.success ? canonical.data : null;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; variant: string }> },
) {
  const { id, variant } = await context.params;

  if (
    !MediaIdSchema.safeParse(id).success ||
    !ImageVariantIdSchema.safeParse(variant).success
  ) {
    return new Response(null, { status: 404 });
  }

  const requestId = renderRequestId(request.headers);
  const headers = new Headers();
  setUpstreamRequestId(headers, requestId);

  try {
    const response = await fetch(
      `${publicApiOrigin()}/api/public/media/${id}/variants/${variant}`,
      {
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        headers,
        signal: AbortSignal.timeout(10_000),
      },
    );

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

    const mime = deliverableMime(variant, response.headers.get("Content-Type"));

    if (!mime) {
      await response.body?.cancel();

      return new Response(null, {
        status: 503,
        headers: { [requestIdHeader]: requestId },
      });
    }

    const contentLength = response.headers.get("Content-Encoding")
      ? null
      : response.headers.get("Content-Length");

    return new Response(response.body, {
      headers: {
        "Content-Type": mime,
        ...(contentLength && /^\d+$/.test(contentLength)
          ? { "Content-Length": contentLength }
          : {}),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        [requestIdHeader]: requestId,
      },
    });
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
