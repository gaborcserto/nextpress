import { DISCOVERY_PATHS } from "@nextpress/shared/discovery-settings";

import { richDocumentHtml } from "./rich-html";
import { canonicalUrl } from "./urls";

import type { PublicFeedSchema } from "@nextpress/shared/api-contracts";
import type { z } from "zod";

import type { FeedChannel, FeedItem } from "./rss";

type PublicFeedItem = z.infer<typeof PublicFeedSchema>["items"][number];

export function feedChannel(
  site: { siteName: string; siteDescription: string },
  origin: URL,
): FeedChannel {
  return {
    title: site.siteName,
    description: site.siteDescription || site.siteName,
    link: canonicalUrl(origin, "/"),
    selfLink: new URL(DISCOVERY_PATHS.rss, origin).href,
  };
}

/** The published snapshot of one post, mapped to feed fields. Only the author name the site shows is used. */
export function feedItem(item: PublicFeedItem, origin: URL): FeedItem {
  const cover = item.cover;

  return {
    title: item.title,
    guid: `nextpress-post-${item.id}`,
    link: canonicalUrl(origin, `/posts/${item.slug}`),
    publishedAt: item.publishedAt,
    summary: item.summary,
    contentHtml: item.content ? richDocumentHtml(item.content, origin) : null,
    author: item.author?.name ?? null,
    categories: item.taxonomies
      .filter(({ type }) => type === "CATEGORY")
      .map(({ name }) => name),
    image: cover
      ? {
          url: new URL(cover.url, origin).href,
          alt: cover.alt,
          width: cover.width,
          height: cover.height,
        }
      : null,
  };
}
