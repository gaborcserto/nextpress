import { PublicPostNeighboursSchema } from "@nextpress/shared/api-contracts";

import { ok, notfound, internalError } from "@/lib/api/http";
import { withRequestLogging } from "@/lib/api/request-logging.server";
import { getPublishedPostNeighbours } from "@/lib/public/public-listings.server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function get(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const neighbours = await getPublishedPostNeighbours((await params).slug);

    const response = neighbours
      ? ok(PublicPostNeighboursSchema.parse(neighbours))
      : notfound();
    response.headers.set("Cache-Control", "no-store");

    return response;
  } catch (error) {
    return internalError(error);
  }
}

export const GET = withRequestLogging("public.content", get);
