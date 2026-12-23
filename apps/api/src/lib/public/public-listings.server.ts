import "server-only";

import { prisma, type Prisma } from "@nextpress/db";
import {
  DEFAULT_POSTS_PER_PAGE,
  MAX_POSTS_OFFSET,
  MAX_POSTS_PER_PAGE,
} from "@nextpress/shared";
import { pageLayouts } from "@nextpress/shared/content";

import { publicPublicationWhere } from "./eligibility";
import {
  projectPublicCover,
  projectPublicPostSummary,
  publicContentSelect,
  publicPostSummarySelect,
  type PublicPostBatch,
  type PublicPostSummary,
} from "./public-content-projection.server";

import type {
  PublicTaxonomyParamsSchema,
  PublicPostNeighboursSchema,
  PublicPageSlide,
} from "@nextpress/shared/api-contracts";
import type { z } from "zod";

export function boundedPagination({
  limit = DEFAULT_POSTS_PER_PAGE,
  offset = 0,
}: {
  limit?: number;
  offset?: number;
}): { limit: number; skip: number } {
  return {
    limit: Number.isFinite(limit)
      ? Math.min(MAX_POSTS_PER_PAGE, Math.max(1, Math.floor(limit)))
      : DEFAULT_POSTS_PER_PAGE,
    skip: Number.isFinite(offset)
      ? Math.min(MAX_POSTS_OFFSET, Math.max(0, Math.floor(offset)))
      : 0,
  };
}

/**
 * Published summaries in list order, with the total count of matching posts. The count uses
 * the same where clause as the page query, so numbered pagination can derive page counts.
 */
export async function getPublishedPosts({
  limit,
  offset,
  taxonomy,
  now = new Date(),
}: {
  limit?: number;
  offset?: number;
  taxonomy?: z.infer<typeof PublicTaxonomyParamsSchema>;
  now?: Date;
} = {}): Promise<PublicPostBatch> {
  const page = boundedPagination({ limit, offset });
  const where: Prisma.PageWhereInput = {
    ...(taxonomy
      ? {
          taxonomies: {
            some: { taxonomy: { type: taxonomy.type, slug: taxonomy.slug } },
          },
        }
      : {}),
    type: "POST",
    ...publicPublicationWhere(now),
  };

  const [rows, total] = await Promise.all([
    prisma.page.findMany({
      where,
      orderBy: [{ publishedAt: "desc" }, { slug: "asc" }],
      skip: page.skip,
      take: page.limit + 1,
      select: publicPostSummarySelect,
    }),
    prisma.page.count({ where }),
  ]);

  return {
    posts: rows.slice(0, page.limit).map(projectPublicPostSummary),
    hasMore: rows.length > page.limit,
    total,
  };
}

export type PublicPostNeighbours = z.infer<typeof PublicPostNeighboursSchema>;

type AdjacentDirection = "newer" | "older";

/**
 * Criteria for the published story immediately before (newer) or after (older) a post in the list
 * order of getPublishedPosts: publication time descending, then slug ascending for equal times.
 * The result is the nearest neighbour in that order, so no collection is read to find it.
 */
export function adjacentPublishedPostWhere(
  current: { slug: string; publishedAt: Date },
  direction: AdjacentDirection,
  now: Date,
): Prisma.PageWhereInput {
  const { slug, publishedAt } = current;
  const position =
    direction === "newer"
      ? {
          OR: [
            { publishedAt: { gt: publishedAt } },
            { publishedAt, slug: { lt: slug } },
          ],
        }
      : {
          OR: [
            { publishedAt: { lt: publishedAt } },
            { publishedAt, slug: { gt: slug } },
          ],
        };

  return { type: "POST", ...publicPublicationWhere(now), ...position };
}

/** The nearest neighbour is the first record when the search runs in the opposite list order. */
export function adjacentPublishedPostOrder(
  direction: AdjacentDirection,
): Prisma.PageOrderByWithRelationInput[] {
  return direction === "newer"
    ? [{ publishedAt: "asc" }, { slug: "desc" }]
    : [{ publishedAt: "desc" }, { slug: "asc" }];
}

/** Public navigation fields only for a published post; null when the post is not publicly visible. */
export async function getPublishedPostNeighbours(
  slug: string,
  now = new Date(),
): Promise<PublicPostNeighbours | null> {
  const current = await prisma.page.findFirst({
    where: { type: "POST", slug, ...publicPublicationWhere(now) },
    select: { slug: true, publishedAt: true },
  });

  if (!current?.publishedAt) {
    return null;
  }

  const anchor = { slug: current.slug, publishedAt: current.publishedAt };
  const select = { slug: true, title: true } as const;
  const [newer, older] = await Promise.all(
    (["newer", "older"] as const).map((direction) =>
      prisma.page.findFirst({
        where: adjacentPublishedPostWhere(anchor, direction, now),
        orderBy: adjacentPublishedPostOrder(direction),
        select,
      }),
    ),
  );

  return { newer: newer ?? null, older: older ?? null };
}

const publicPageSlideSelect = {
  slug: true,
  title: true,
  layout: true,
  cover: publicContentSelect.cover,
} satisfies Prisma.PageSelect;

/**
 * Standard and gallery pages that may appear in the homepage carousel. Home, the posts listing and
 * other system layouts are never public carousel slides, and drafts, scheduled and private pages
 * fail the same publication filter as posts.
 */
export async function findPublishedPageSlides({
  ids,
  now = new Date(),
}: {
  ids: string[];
  now?: Date;
}): Promise<Array<{ id: string; slide: PublicPageSlide }>> {
  if (ids.length === 0) {
    return [];
  }

  const rows = await prisma.page.findMany({
    where: {
      type: "PAGE",
      layout: { in: [pageLayouts.standard, pageLayouts.gallery] },
      ...publicPublicationWhere(now),
      id: { in: ids },
    },
    select: { id: true, ...publicPageSlideSelect },
  });

  const byId = new Map(
    rows.map(({ id, slug, title, layout, cover }) => [
      id,
      {
        id,
        slide: {
          kind: "PAGE" as const,
          slug,
          title,
          layout:
            layout === pageLayouts.gallery
              ? ("GALLERY" as const)
              : ("STANDARD" as const),
          cover: projectPublicCover(cover),
        },
      },
    ]),
  );

  return ids.flatMap((id) => {
    const item = byId.get(id);

    return item ? [item] : [];
  });
}

export async function findPublishedPostSummaries({
  ids,
  taxonomyId,
  take,
  now = new Date(),
}: {
  ids?: string[];
  taxonomyId?: string;
  take: number;
  now?: Date;
}): Promise<Array<{ id: string; summary: PublicPostSummary }>> {
  if (ids && ids.length === 0) {
    return [];
  }

  const rows = await prisma.page.findMany({
    where: {
      type: "POST",
      ...publicPublicationWhere(now),
      ...(ids ? { id: { in: ids } } : {}),
      ...(taxonomyId ? { taxonomies: { some: { taxonomyId } } } : {}),
    },
    orderBy: [{ publishedAt: "desc" }, { slug: "asc" }],
    take: ids ? ids.length : take,
    select: { id: true, ...publicPostSummarySelect },
  });

  const projected = rows.map(({ id, ...row }) => ({
    id,
    summary: projectPublicPostSummary(row),
  }));

  if (!ids) {
    return projected;
  }

  const byId = new Map(projected.map((item) => [item.id, item]));

  return ids.flatMap((id) => {
    const item = byId.get(id);

    return item ? [item] : [];
  });
}
