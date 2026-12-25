import {
  DISCOVERY_PATHS,
  searchEngineIndexingPermitted,
} from "@nextpress/shared/discovery-settings";

import { localizedHref } from "@/lib/i18n/routing";

import type { Metadata } from "next";

import type { Locale } from "@/lib/i18n/messages";

export function siteOrigin(): URL {
  const configured = process.env.SITE_URL;

  if (!configured && process.env.NODE_ENV === "production") {
    throw new Error("SITE_URL is required for public canonical URLs");
  }

  const origin = new URL(configured || "http://localhost:49100");

  if (
    !["http:", "https:"].includes(origin.protocol) ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  ) {
    throw new Error("SITE_URL must be a canonical HTTP(S) origin");
  }

  return origin;
}

/**
 * Page metadata with the canonical URL and, when enabled, RSS autodiscovery. Next replaces the whole
 * alternates value per page rather than merging it, so the feed link must be set on each page.
 */
export function contentMetadata(
  title: string,
  pathname: string,
  description?: string,
  locale: Locale = "en",
  { rssFeed = false }: { rssFeed?: boolean } = {},
): Metadata {
  const url = new URL(localizedHref(pathname, locale), siteOrigin());

  return {
    title,
    ...(description ? { description } : {}),
    alternates: {
      canonical: url,
      ...(rssFeed
        ? {
            types: {
              "application/rss+xml": new URL(DISCOVERY_PATHS.rss, siteOrigin()),
            },
          }
        : {}),
    },
    openGraph: {
      title,
      url,
      type: "website",
      ...(description ? { description } : {}),
    },
  };
}

/**
 * Whether public pages may be indexed. The deployment restriction is applied here as well as in
 * the API, so a restricted deployment stays non-indexable even if the stored preference is on.
 */
export function searchEngineIndexingAllowed(discovery: {
  searchEngineIndexing: boolean;
}): boolean {
  return (
    searchEngineIndexingPermitted(process.env) && discovery.searchEngineIndexing
  );
}
