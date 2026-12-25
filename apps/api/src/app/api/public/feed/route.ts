import { internalError, notfound, ok } from "@/lib/api/http";
import { withRequestLogging } from "@/lib/api/request-logging.server";
import { getPublishedFeed } from "@/lib/public/feed.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function get() {
  try {
    const feed = await getPublishedFeed();

    if (!feed) {
      return notfound("Feed unavailable");
    }

    const response = ok(feed);
    response.headers.set("Cache-Control", "no-store");

    return response;
  } catch (error) {
    return internalError(error);
  }
}

export const GET = withRequestLogging("public.content", get);
