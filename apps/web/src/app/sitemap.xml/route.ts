import { searchEngineIndexingPermitted } from "@nextpress/shared/discovery-settings";

import {
  documentResponse,
  unavailableResponse,
  upstreamFailureResponse,
} from "@/lib/feeds/responses";
import { sitemapXml } from "@/lib/feeds/sitemap";
import { collectSitemapEntries } from "@/lib/feeds/sitemap-source.server";
import { getPublicSiteSettings } from "@/lib/settings/public-site-settings.server";
import { searchEngineIndexingAllowed, siteOrigin } from "@/lib/settings/seo";

export const dynamic = "force-dynamic";

// Not offered while indexing is off, so no URL list is published for a non-indexable site.
export async function GET(request: Request) {
  if (!searchEngineIndexingPermitted(process.env)) {
    return unavailableResponse(404, "Sitemap is not available");
  }

  try {
    const settings = await getPublicSiteSettings();

    if (!searchEngineIndexingAllowed(settings.discovery)) {
      return unavailableResponse(404, "Sitemap is not available");
    }

    const entries = await collectSitemapEntries(siteOrigin());

    return documentResponse(request, sitemapXml(entries), "application/xml");
  } catch (error) {
    return upstreamFailureResponse(error);
  }
}
