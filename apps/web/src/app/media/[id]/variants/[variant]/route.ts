import {
  ImageVariantIdSchema,
  MediaIdSchema,
  MediaInputMimeSchema,
} from "@nextpress/shared/media";
import { requestIdHeader } from "@nextpress/shared/request-correlation";

import { proxyPublicMedia } from "@/lib/media/proxy-public-media.server";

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

  return proxyPublicMedia(
    request,
    `/api/public/media/${id}/variants/${variant}`,
    (response, requestId) => deliverVariant(response, requestId, variant),
  );
}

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

async function deliverVariant(
  response: Response,
  requestId: string,
  variant: string,
) {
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
}
