import {
  DISCOVERY_PATHS,
  searchEngineIndexingPermitted,
} from "@nextpress/shared/discovery-settings";

import {
  documentResponse,
  upstreamFailureResponse,
} from "@/lib/feeds/responses";
import { robotsTxt } from "@/lib/feeds/robots";
import { getPublicSiteSettings } from "@/lib/settings/public-site-settings.server";
import { searchEngineIndexingAllowed, siteOrigin } from "@/lib/settings/seo";

export const dynamic = "force-dynamic";

// The sitemap is named only while indexing is permitted. Crawling stays open either way, so noindex
// signals on previously indexed pages remain discoverable.
export async function GET(request: Request) {
  if (!searchEngineIndexingPermitted(process.env)) {
    return documentResponse(request, robotsTxt(null), "text/plain");
  }

  try {
    const settings = await getPublicSiteSettings();

    const sitemapUrl = searchEngineIndexingAllowed(settings.discovery)
      ? new URL(DISCOVERY_PATHS.sitemap, siteOrigin()).href
      : null;

    return documentResponse(request, robotsTxt(sitemapUrl), "text/plain");
  } catch (error) {
    return upstreamFailureResponse(error);
  }
}
