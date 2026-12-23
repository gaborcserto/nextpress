import { ImageVariantIdSchema, MediaIdSchema } from "@nextpress/shared/media";

import { internalError, notfound } from "@/lib/api";
import { withRequestLogging } from "@/lib/api/request-logging.server";
import { ContentNotFoundError } from "@/lib/auth/content-access";
import { serveMediaVariant } from "@/lib/services/media-serving.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function get(
  _request: Request,
  context: { params: Promise<{ id: string; variant: string }> },
) {
  const { id, variant } = await context.params;

  if (
    !MediaIdSchema.safeParse(id).success ||
    !ImageVariantIdSchema.safeParse(variant).success
  ) {
    return notfound();
  }

  try {
    return await serveMediaVariant(id, variant);
  } catch (error) {
    return error instanceof ContentNotFoundError
      ? notfound()
      : internalError(error);
  }
}

export const GET = withRequestLogging("public.media", get);
