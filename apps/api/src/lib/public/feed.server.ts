import "server-only";

import { prisma, type Prisma } from "@nextpress/db";
import { parsePublicRichContent } from "@nextpress/shared/content";

import { publicPublicationWhere } from "./eligibility";
import {
  projectPublicPostSummary,
  publicPostSummarySelect,
} from "./public-content-projection.server";
import { readStoredDiscoverySettings } from "../settings/discovery-settings.server";

import type { PublicFeedSchema } from "@nextpress/shared/api-contracts";
import type { z } from "zod";

export type PublicFeed = z.infer<typeof PublicFeedSchema>;

/**
 * The newest published posts for RSS, or null while the feed is disabled. The stored limit and
 * content mode apply here, so the feed never reads more posts or bodies than it publishes.
 */
export async function getPublishedFeed(
  now = new Date(),
): Promise<PublicFeed | null> {
  const settings = await readStoredDiscoverySettings();

  if (!settings.rssEnabled) {
    return null;
  }

  const query: Prisma.PageFindManyArgs = {
    where: { type: "POST", ...publicPublicationWhere(now) },
    orderBy: [{ publishedAt: "desc" }, { slug: "asc" }],
    take: settings.rssPostLimit,
  };

  // Summary mode never selects article bodies; full mode selects them in a separate, typed query.
  if (settings.rssContentMode === "full") {
    const rows = await prisma.page.findMany({
      ...query,
      select: { ...publicPostSummarySelect, id: true, content: true },
    });

    return {
      contentMode: "full",
      items: rows.map(({ id, content, ...row }) => ({
        ...projectPublicPostSummary(row),
        id,
        content: parsePublicRichContent(content),
      })),
    };
  }

  const rows = await prisma.page.findMany({
    ...query,
    select: { ...publicPostSummarySelect, id: true },
  });

  return {
    contentMode: "summary",
    items: rows.map(({ id, ...row }) => ({
      ...projectPublicPostSummary(row),
      id,
    })),
  };
}
