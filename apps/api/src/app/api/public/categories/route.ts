import { PublicCategoryBatchSchema } from "@nextpress/shared/api-contracts";

import { bad, ok, internalError } from "@/lib/api/http";
import { withRequestLogging } from "@/lib/api/request-logging.server";
import { parseStrictPublicPagination } from "@/lib/public/public-pagination";
import { getPublishedCategories } from "@/lib/public/public-taxonomies.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function get(req: Request) {
  const pagination = parseStrictPublicPagination(new URL(req.url).searchParams);

  if (!pagination) {
    return bad("Invalid pagination");
  }

  try {
    const response = ok(
      PublicCategoryBatchSchema.parse(await getPublishedCategories(pagination)),
    );
    response.headers.set("Cache-Control", "no-store");

    return response;
  } catch (error) {
    return internalError(error);
  }
}

export const GET = withRequestLogging("public.content", get);
