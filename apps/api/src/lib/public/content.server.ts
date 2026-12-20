import "server-only";

import { prisma, type Prisma } from "@nextpress/db";
import {
  DEFAULT_POSTS_PER_PAGE,
  MAX_POSTS_OFFSET,
  MAX_POSTS_PER_PAGE,
} from "@nextpress/shared";
import { PublicTaxonomyParamsSchema } from "@nextpress/shared/api-contracts";
import {
  ContentSlugSchema,
  pageLayouts,
  resolvePageType,
  richContentText,
  richContentMediaIds,
} from "@nextpress/shared/content";
import { imageVariantConfig, maxGalleryImages } from "@nextpress/shared/media";
import {
  pageMediaIds,
  readPageDocument,
} from "@nextpress/shared/page-document";

import { publishedPagePaths } from "@/lib/repos/page-hierarchy";

import { publicPublicationWhere } from "./eligibility";
import { parsePublicRichContent } from "./rich-content";
import { projectVariantDescriptors } from "../services/media-variant-projection";

import type {
  PublicContentSchema,
  PublicNavigationSchema,
  PublicPostSummarySchema,
  PublicPostBatchSchema,
  PublicPostNeighboursSchema,
  PublicTaxonomyBatchSchema,
  PublicCategoryBatchSchema,
  PublicTagBatchSchema,
  PublicPageSlide,
} from "@nextpress/shared/api-contracts";
import type { z } from "zod";

const publicContentSelect = {
  slug: true,
  title: true,
  excerpt: true,
  content: true,
  pageDocument: true,
  publishedAt: true,
  editorialLabel: true,
  author: { select: { name: true } },
  taxonomies: {
    select: { taxonomy: { select: { type: true, slug: true, name: true } } },
  },
  cover: {
    select: {
      id: true,
      key: true,
      url: true,
      alt: true,
      mime: true,
      width: true,
      height: true,
      variants: {
        where: { version: imageVariantConfig.version },
        select: {
          variant: true,
          version: true,
          sourceKey: true,
          width: true,
          height: true,
          mime: true,
          size: true,
        },
      },
    },
  },
} satisfies Prisma.PageSelect;

const publicPageSelect = {
  ...publicContentSelect,
  id: true,
  layout: true,
  listingTaxonomy: { select: { type: true, slug: true } },
  gallery: {
    orderBy: [{ sort: "asc" }, { mediaId: "asc" }],
    take: maxGalleryImages,
    select: {
      media: {
        select: {
          id: true,
          url: true,
          alt: true,
          width: true,
          height: true,
          caption: true,
          mime: true,
          key: true,
          variants: {
            where: { version: imageVariantConfig.version },
            select: {
              variant: true,
              version: true,
              sourceKey: true,
              width: true,
              height: true,
              mime: true,
              size: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.PageSelect;

async function projectPublicPage(
  row: Prisma.PageGetPayload<{ select: typeof publicPageSelect }>,
): Promise<PublicPublishedPage> {
  const pageType = resolvePageType(row.layout);
  const filter = PublicTaxonomyParamsSchema.safeParse(row.listingTaxonomy);

  const content = await projectPublicContent(row);

  return {
    ...content,
    pageType,
    ...(pageType === "gallery"
      ? {
          gallery: (row.gallery ?? []).flatMap(
            ({ media: { mime, key, variants, ...media } }) => {
              if (media.url !== `/media/${media.id}`) {
                return [];
              }

              const descriptors = projectVariantDescriptors(
                media.id,
                key,
                variants,
              );

              return [
                {
                  ...media,
                  ...(descriptors.length ? { variants: descriptors } : {}),
                  ...(mime === "image/gif" ? { gif: true as const } : {}),
                },
              ];
            },
          ),
        }
      : {}),
    ...(pageType === "posts" && filter.success
      ? { postsFilter: filter.data }
      : {}),
  };
}

const publicPostSummarySelect = {
  slug: true,
  title: true,
  excerpt: true,
  // Stored at write time, so summaries never load article bodies.
  readingMinutes: true,
  editorialLabel: true,
  publishedAt: true,
  author: { select: { name: true } },
  taxonomies: {
    select: { taxonomy: { select: { type: true, slug: true, name: true } } },
  },
  cover: publicContentSelect.cover,
} satisfies Prisma.PageSelect;

type PublicContentRow = Prisma.PageGetPayload<{
  select: typeof publicContentSelect;
}>;
type PublicPostSummaryRow = Prisma.PageGetPayload<{
  select: typeof publicPostSummarySelect;
}>;

const publicPageNavigationSelect = {
  slug: true,
  title: true,
  inHeaderMenu: true,
  inFooterMenu: true,
} satisfies Prisma.PageSelect;

type PublicPageNavigationRow = Prisma.PageGetPayload<{
  select: typeof publicPageNavigationSelect;
}>;

type PublicContent = z.infer<typeof PublicContentSchema>;
type PublicPublishedPost = PublicContent;
type PublicPublishedPage = PublicContent;
type PublicPageNavigation = z.infer<typeof PublicNavigationSchema>;
export type PublicPostSummary = z.infer<typeof PublicPostSummarySchema>;
type PublicPostBatch = z.infer<typeof PublicPostBatchSchema>;

function projectPublicCover(
  cover: PublicContentRow["cover"],
): PublicContent["cover"] {
  if (
    !cover ||
    !cover.mime.startsWith("image/") ||
    !/^\/(?!\/)/.test(cover.url) ||
    // Rejecting control characters is intentional at this untrusted URL boundary.
    // eslint-disable-next-line no-control-regex
    /[\\\u0000-\u0020]/.test(cover.url)
  ) {
    return null;
  }

  const variants = projectVariantDescriptors(
    cover.id,
    cover.key,
    cover.variants,
  );

  return {
    url: cover.url,
    alt: cover.alt ?? "",
    ...(variants.length ? { variants } : {}),
    ...(cover.mime === "image/gif" ? { gif: true as const } : {}),
    ...(cover.alt === "" ? { decorative: true as const } : {}),
    width: cover.width,
    height: cover.height,
  };
}

async function projectPublicContent(
  row: PublicContentRow,
): Promise<PublicContent> {
  if (!row.publishedAt) {
    throw new Error("Missing publication time");
  }

  const document = row.pageDocument ? readPageDocument(row.pageDocument) : null;
  const content = parsePublicRichContent(row.content);
  const intro = parsePublicRichContent(row.excerpt);

  const mediaIds = [
    ...new Set([
      ...richContentMediaIds(content),
      ...richContentMediaIds(intro),
      ...(document?.supported ? pageMediaIds(document.document) : []),
    ]),
  ];
  const media = mediaIds.length
    ? await prisma.media.findMany({
        where: { id: { in: mediaIds }, mime: { startsWith: "image/" } },
        select: {
          id: true,
          mime: true,
          key: true,
          width: true,
          height: true,
          variants: {
            where: { version: imageVariantConfig.version },
            select: {
              variant: true,
              version: true,
              sourceKey: true,
              width: true,
              height: true,
              mime: true,
              size: true,
            },
          },
        },
      })
    : [];

  const gifs = media.filter(({ mime }) => mime === "image/gif");
  const contentMedia = media.map(({ id, key, width, height, variants }) => {
    const descriptors = projectVariantDescriptors(id, key, variants);

    return { id, width, height, variants: descriptors };
  });

  return {
    ...(gifs.length ? { gifMediaIds: gifs.map(({ id }) => id) } : {}),
    ...(contentMedia.length ? { contentMedia } : {}),
    ...(row.pageDocument
      ? { pageDocument: document?.supported ? document.document : null }
      : {}),
    slug: row.slug,
    title: row.title,
    editorialLabel: row.editorialLabel,
    summary: richContentText(intro),
    intro,
    content,
    publishedAt: row.publishedAt.toISOString(),
    author: row.author?.name ? { name: row.author.name } : null,
    taxonomies: row.taxonomies.map(({ taxonomy }) => ({
      type: taxonomy.type,
      slug: taxonomy.slug,
      name: taxonomy.name,
    })),
    cover: projectPublicCover(row.cover),
  };
}

function projectPublicPostSummary(
  row: PublicPostSummaryRow,
): PublicPostSummary {
  if (!row.publishedAt) {
    throw new Error("Missing publication time");
  }

  return {
    cover: projectPublicCover(row.cover),
    slug: row.slug,
    title: row.title,
    summary: richContentText(parsePublicRichContent(row.excerpt)),
    readingMinutes: row.readingMinutes,
    editorialLabel: row.editorialLabel,
    publishedAt: row.publishedAt.toISOString(),
    author: row.author?.name ? { name: row.author.name } : null,
    taxonomies: row.taxonomies.map(({ taxonomy }) => ({
      type: taxonomy.type,
      slug: taxonomy.slug,
      name: taxonomy.name,
    })),
  };
}

/** A public post must have an explicit publication time at or before this request. */
export async function getPublishedPost(
  slug: string,
): Promise<PublicPublishedPost | null> {
  if (!ContentSlugSchema.safeParse(slug).success || slug !== slug.trim()) {
    return null;
  }

  const row = await prisma.page.findFirst({
    where: {
      slug,
      type: "POST",
      ...publicPublicationWhere(new Date()),
    },
    select: publicContentSelect,
  });

  if (!row?.publishedAt) {
    return null;
  }

  return projectPublicContent(row);
}

/** Static pages use the same strict publication boundary as public posts. */
export async function getPublishedPage(
  slug: string,
  expectedPath?: string,
): Promise<PublicPublishedPage | null> {
  if (!ContentSlugSchema.safeParse(slug).success || slug !== slug.trim()) {
    return null;
  }

  const now = new Date();
  const match = await prisma.$transaction(
    async (tx) => {
      const row = await tx.page.findFirst({
        where: { slug, type: "PAGE", ...publicPublicationWhere(now) },
        select: publicPageSelect,
      });

      if (!row?.publishedAt) {
        return null;
      }

      const paths = await publishedPagePaths(tx, [row.id], now);
      const canonicalPath = paths.get(row.id);

      return canonicalPath && (!expectedPath || expectedPath === canonicalPath)
        ? { row, canonicalPath }
        : null;
    },
    { isolationLevel: "RepeatableRead" },
  );

  return match
    ? {
        ...(await projectPublicPage(match.row)),
        canonicalPath: match.canonicalPath,
      }
    : null;
}

export async function getPublishedHome(): Promise<PublicPublishedPage | null> {
  const row = await prisma.page.findFirst({
    where: {
      type: "PAGE",
      layout: pageLayouts.home,
      ...publicPublicationWhere(new Date()),
    },
    select: publicPageSelect,
  });

  return row?.publishedAt ? projectPublicPage(row) : null;
}

/** Navigation is selected only from pages currently available to the public. */
export async function getPublicPageNavigation(): Promise<PublicPageNavigation> {
  const rows = await prisma.page.findMany({
    where: {
      type: "PAGE",
      ...publicPublicationWhere(new Date()),
      OR: [{ inHeaderMenu: true }, { inFooterMenu: true }],
    },
    // The model has no menu position; title and slug give stable alphabetical ordering.
    orderBy: [{ title: "asc" }, { slug: "asc" }],
    select: publicPageNavigationSelect,
  });

  const project = ({ slug, title }: PublicPageNavigationRow) => ({
    slug,
    title,
  });

  return {
    header: rows.filter(({ inHeaderMenu }) => inHeaderMenu).map(project),
    footer: rows.filter(({ inFooterMenu }) => inFooterMenu).map(project),
  };
}

/** Clamps untrusted pagination to the public bounds shared by every list endpoint. */
function boundedPagination({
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

export async function getPublishedTaxonomyPosts(
  params: z.infer<typeof PublicTaxonomyParamsSchema>,
  pagination: { limit: number; offset: number },
): Promise<z.infer<typeof PublicTaxonomyBatchSchema> | null> {
  const parsed = PublicTaxonomyParamsSchema.safeParse(params);

  if (!parsed.success) {
    return null;
  }

  const now = new Date();

  const taxonomy = await prisma.taxonomy.findFirst({
    where: { type: parsed.data.type, slug: parsed.data.slug },
    select: { type: true, slug: true, name: true },
  });

  if (!taxonomy) {
    return null;
  }

  const batch = await getPublishedPosts({
    ...pagination,
    taxonomy: parsed.data,
    now,
  });

  return {
    taxonomy: { type: taxonomy.type, slug: taxonomy.slug, name: taxonomy.name },
    ...batch,
  };
}

/**
 * Taxonomy definitions that have at least one published post, ordered by slug. The post count
 * uses the same publication boundary as the listing, so counts match what the public can open.
 */
async function getPublishedTaxonomyDirectory(
  type: "TAG" | "CATEGORY",
  pagination: { limit?: number; offset?: number },
  now = new Date(),
) {
  const page = boundedPagination(pagination);
  const publishedPosts: Prisma.PageWhereInput = {
    type: "POST",
    ...publicPublicationWhere(now),
  };
  const where: Prisma.TaxonomyWhereInput = {
    type,
    pages: { some: { page: publishedPosts } },
  };

  const [rows, total] = await Promise.all([
    prisma.taxonomy.findMany({
      where,
      orderBy: { slug: "asc" },
      skip: page.skip,
      take: page.limit + 1,
      select: {
        slug: true,
        name: true,
        _count: { select: { pages: { where: { page: publishedPosts } } } },
      },
    }),
    prisma.taxonomy.count({ where }),
  ]);

  return {
    items: rows.slice(0, page.limit).map(({ slug, name, _count }) => ({
      slug,
      name,
      postCount: _count.pages,
    })),
    total,
    hasMore: rows.length > page.limit,
  };
}

export async function getPublishedTags(
  pagination: { limit?: number; offset?: number } = {},
): Promise<z.infer<typeof PublicTagBatchSchema>> {
  const { items, total, hasMore } = await getPublishedTaxonomyDirectory(
    "TAG",
    pagination,
  );

  return {
    tags: items.map((tag) => ({ type: "TAG", ...tag })),
    total,
    hasMore,
  };
}

export async function getPublishedCategories(
  pagination: { limit?: number; offset?: number } = {},
): Promise<z.infer<typeof PublicCategoryBatchSchema>> {
  const { items, total, hasMore } = await getPublishedTaxonomyDirectory(
    "CATEGORY",
    pagination,
  );

  return {
    categories: items.map((category) => ({ type: "CATEGORY", ...category })),
    total,
    hasMore,
  };
}

/**
 * Published story summaries with their internal ids, for homepage composition. Without `ids`
 * the results use the list order of getPublishedPosts; with `ids` they are returned in the
 * order of the request, and unavailable ids are omitted.
 */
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
