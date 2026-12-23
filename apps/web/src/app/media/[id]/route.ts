import { documentMime, MediaInputMimeSchema } from "@nextpress/shared/media";
import { requestIdHeader } from "@nextpress/shared/request-correlation";

import { proxyPublicMedia } from "@/lib/media/proxy-public-media.server";

export async function GET(
  request: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;

  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) {
    return new Response(null, { status: 404 });
  }

  return proxyPublicMedia(request, `/api/public/media/${id}`, deliverMedia);
}

// Documents are served as sandboxed attachments; images keep their canonical type.
async function deliverMedia(response: Response, requestId: string) {
  const disposition = response.headers.get("Content-Disposition");
  const pdf =
    response.headers.get("Content-Type") === documentMime &&
    disposition?.startsWith("attachment;");

  const mime = MediaInputMimeSchema.safeParse(
    response.headers.get("Content-Type"),
  );

  if (!mime.success && !pdf) {
    await response.body?.cancel();

    return new Response(null, {
      status: 503,
      headers: { [requestIdHeader]: requestId },
    });
  }

  return new Response(response.body, {
    headers: {
      "Content-Type": mime.data ?? documentMime,
      ...(pdf && disposition
        ? {
            "Content-Disposition": disposition,
            "Content-Security-Policy": "sandbox; default-src 'none'",
          }
        : {}),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      [requestIdHeader]: requestId,
    },
  });
}
