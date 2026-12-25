import { PublicFeedSchema } from "@nextpress/shared/api-contracts";

import { fetchPublic } from "@/lib/content/public-api.server";
import {
  documentResponse,
  unavailableResponse,
  upstreamFailureResponse,
} from "@/lib/feeds/responses";
import { rssXml } from "@/lib/feeds/rss";
import { feedChannel, feedItem } from "@/lib/feeds/rss-feed";
import { getPublicSiteSettings } from "@/lib/settings/public-site-settings.server";
import { siteOrigin } from "@/lib/settings/seo";

export const dynamic = "force-dynamic";

// A disabled feed is reported as unavailable, never as an empty feed that readers would keep polling.
export async function GET(request: Request) {
  try {
    const settings = await getPublicSiteSettings();

    if (!settings.discovery.rssFeed) {
      return unavailableResponse(404, "RSS feed is not available");
    }

    const feed = await fetchPublic("feed", PublicFeedSchema, true);

    if (!feed) {
      return unavailableResponse(404, "RSS feed is not available");
    }

    const origin = siteOrigin();
    const xml = rssXml(
      feedChannel(settings, origin),
      feed.items.map((item) => feedItem(item, origin)),
    );

    return documentResponse(request, xml, "application/rss+xml");
  } catch (error) {
    return upstreamFailureResponse(error);
  }
}
